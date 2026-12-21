// The web app and the CLI share one core (src/lib) and must not drift
// apart. These tests hold the layout of docs/decisions.md ("One core, two
// front ends") in place: what each directory may import, and that both
// front ends reach the engine through the same shared calls instead of
// their own copies.

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';
import { SHARED_CORE } from './prompts/cliPrompt';

const ROOT = new URL('..', import.meta.url).pathname;

function filesUnder(dir: string): string[] {
  const abs = join(ROOT, dir);
  let entries: string[];
  try {
    entries = readdirSync(abs);
  } catch {
    return [];
  }
  return entries.flatMap((name) => {
    const path = join(abs, name);
    if (statSync(path).isDirectory()) return filesUnder(relative(ROOT, path));
    return /\.(ts|tsx)$/.test(name) ? [relative(ROOT, path)] : [];
  });
}

const isTest = (file: string) => /\.test\.tsx?$/.test(file);
const source = (file: string) => readFileSync(join(ROOT, file), 'utf8');

/** The code with comments taken out, so a comment that mentions localStorage is not a use of it. */
const code = (file: string) =>
  source(file)
    .replace(/(^|\s)\/\/.*$/gm, '$1') // first: a line comment can name a path with a /* in it
    .replace(/\/\*[\s\S]*?\*\//g, '');

interface Import {
  from: string;
  names: string[];
  /** `import type`: erased when compiled, so it loads nothing. */
  typeOnly: boolean;
}

/** Every static import and re-export: where from, and the names taken (types included). */
function importsOf(file: string): Import[] {
  const out: Import[] = [];
  const text = code(file);
  for (const m of text.matchAll(/(?:import|export)\s+(type\s+)?([\s\S]*?)\s+from\s+['"]([^'"]+)['"]/g)) {
    const clause = m[2]!;
    const braced = clause.match(/\{([\s\S]*)\}/)?.[1] ?? '';
    const names = braced
      .split(',')
      .map((n) => n.trim().replace(/^type\s+/, '').split(/\s+as\s+/)[0]!.trim())
      .filter(Boolean);
    const plain = clause.replace(/\{[\s\S]*\}/, '').replace(/[,\s]/g, '');
    if (plain && plain !== '*' && !plain.startsWith('*as')) names.push(plain);
    out.push({ from: m[3]!, names, typeOnly: !!m[1] });
  }
  for (const m of text.matchAll(/import\s+['"]([^'"]+)['"]/g)) out.push({ from: m[1]!, names: [], typeOnly: false });
  for (const m of text.matchAll(/import\(\s*['"]([^'"]+)['"]\s*\)/g)) out.push({ from: m[1]!, names: [], typeOnly: false });
  return out;
}

const LIB = filesUnder('src/lib');
const CATALOG = filesUnder('src/catalog');
const CLI = filesUnder('src/cli');
const WEB = [...filesUnder('src/components'), ...filesUnder('src/state'), 'src/App.tsx', 'src/main.tsx', 'src/pages.ts', 'src/frameGuard.ts'];

describe('src/lib, the shared core', () => {
  it('imports only from src/lib and the catalogue, yaml and zod in src/lib/config only, and zxcvbn in the package\'s zxcvbn entry only', () => {
    // Reading a configuration is the core's (docs/decisions.md, "The core as a package"): its schema needs zod and its
    // YAML reader yaml. The package's zxcvbn entry loads the library on first use. Nothing else in the core takes a
    // package. Its data is the catalogue's (src/catalog), which it may import.
    const configPackage = (f: string, from: string) =>
      (f.startsWith('src/lib/config/') && /^(yaml|zod)$/.test(from)) || (f === 'src/lib/zxcvbnEntry.ts' && from === 'zxcvbn');
    const within = (f: string, from: string) => from.startsWith('.') && /^src\/(lib|catalog)\//.test(join(f, '..', from));
    const outside = LIB.filter((f) => !isTest(f)).flatMap((f) =>
      importsOf(f)
        .filter((i) => !within(f, i.from) && !configPackage(f, i.from))
        .map((i) => `${f} imports ${i.from}`),
    );
    expect(outside).toEqual([]);
  });

  it('uses no browser or Node global, so it runs in both', () => {
    const globals = /\b(window|document|localStorage|sessionStorage|navigator|process)\.|\bnew Worker\b|\brequire\(|['"]node:/;
    const uses = LIB.filter((f) => !isTest(f)).flatMap((f) =>
      code(f)
        .split('\n')
        .map((line, i) => ({ line, n: i + 1 }))
        .filter(({ line }) => globals.test(line))
        .map(({ line, n }) => `${f}:${n}: ${line.trim()}`),
    );
    expect(uses).toEqual([]);
  });

  it('has tests that reach into neither front end', () => {
    const reaching = LIB.filter(isTest).flatMap((f) =>
      importsOf(f)
        .filter((i) => /\/(components|state|cli|prompts)\/|^react/.test(i.from))
        .map((i) => `${f} imports ${i.from}`),
    );
    expect(reaching).toEqual([]);
  });
});

describe('src/catalog, the configuration library', () => {
  it('is a leaf: it imports only itself, its JSON files and zod', () => {
    // It can become a package of its own without moving (docs/decisions.md, "The configuration library").
    const outside = CATALOG.filter((f) => !isTest(f)).flatMap((f) =>
      importsOf(f)
        .filter((i) => i.from !== 'zod' && !(i.from.startsWith('.') && join(f, '..', i.from).startsWith('src/catalog/')))
        .map((i) => `${f} imports ${i.from}`),
    );
    expect(outside).toEqual([]);
  });

  it('uses no browser or Node global, so it loads in both', () => {
    const globals = /\b(window|document|localStorage|sessionStorage|navigator|process|Buffer|__dirname|__filename)\b|\brequire\(|['"]node:/;
    const uses = CATALOG.filter((f) => !isTest(f)).flatMap((f) =>
      code(f)
        .split('\n')
        .map((line, i) => ({ line, n: i + 1 }))
        .filter(({ line }) => globals.test(line))
        .map(({ line, n }) => `${f}:${n}: ${line.trim()}`),
    );
    expect(uses).toEqual([]);
  });

  it('has its swap data read by the swap manager alone, src/lib/swaps.ts', () => {
    // Every kind of swap goes through one manager (the spec's decision 6): twists, ease spellings, scoring, the swaps
    // panel, the config check and the CLI ask it, and never read the sets, the tag symbols or the closing marks.
    const swapData = /\blanguage\s*\.\s*swaps\b|\blanguage\s*:\s*\{[^}]*\bswaps\b|swaps\.json|catalog\/swapRules/;
    const readers = [...LIB, ...CLI, ...WEB, ...filesUnder('src/prompts')]
      .filter((f) => !isTest(f) && f !== 'src/lib/swaps.ts' && swapData.test(code(f)))
      .map((f) => `${f} reads the swap data`);
    expect(readers).toEqual([]);
    expect(swapData.test(code('src/lib/swaps.ts'))).toBe(true);
  });

  it('is reached by the front ends only through the core\'s accessor, src/lib/catalog.ts, but for the source each installs at startup', () => {
    // A source names the files a front end carries (README.md, "Base and domains"): the web app's (web.ts, with the
    // loaders and the shell's words it is made of) and tep's (bundled.ts, its bin.ts and main.ts) are picked by the
    // front end itself, so neither carries the other's.
    const source: Record<string, readonly string[]> = {
      'src/main.tsx': ['./catalog/shell'],
      'src/pages.ts': ['./catalog/web', './catalog/webDomains'],
      'src/cli/bin.ts': ['../catalog/bundled'],
      'src/cli/main.ts': ['../catalog/bundled'],
    };
    const reaching = [...CLI, ...WEB].filter((f) => !isTest(f)).flatMap((f) =>
      importsOf(f)
        .filter((i) => /(^|\/)catalog\//.test(i.from) && !source[f]?.includes(i.from))
        .map((i) => `${f} imports ${i.from}`),
    );
    expect(reaching).toEqual([]);
  });
});

describe('the front ends', () => {
  it('keep apart: the web never imports the CLI', () => {
    const crossing = WEB.flatMap((f) =>
      importsOf(f)
        .filter((i) => /(^|\/)cli\//.test(i.from))
        .map((i) => `${f} imports ${i.from}`),
    );
    expect(crossing).toEqual([]);
  });

  it('keep apart: the CLI imports only src/lib, Node, its own packages and package.json', () => {
    const allowed = /^(\.\/|\.\.\/lib\/|\.\.\/catalog\/bundled$|node:|yaml$|zod$|@clack\/prompts$|\.\.\/\.\.\/package\.json$|vitest$)/;
    const outside = CLI.flatMap((f) =>
      importsOf(f)
        .filter((i) => !allowed.test(i.from) && !(isTest(f) && (i.from === '../catalog/load' || /^\.\.\/\.\.\//.test(i.from))))
        .map((i) => `${f} imports ${i.from}`),
    );
    expect(outside).toEqual([]);
  });

  /**
   * The engine's inner steps, which a front end must reach only through the
   * shared pipeline (inputsFor, runInputs, presentSuggestions) and readings
   * (scoreReadings). A front end importing one of these is a front end
   * about to do the step its own way.
   */
  const INNER = ['generate', 'fromSentence', 'scoreCold', 'strengthBits', 'rawBits', 'scoreDifficulty', 'difficultyIn', 'sortSuggestions', 'activeMappings', 'strengthLevel', 'memorabilityLevel', 'strengthWord'];

  it('the CLI reaches the engine only through the shared pipeline', () => {
    const inner = CLI.filter((f) => !isTest(f)).flatMap((f) =>
      importsOf(f)
        .filter((i) => i.from.startsWith('../lib/'))
        .flatMap((i) => i.names.filter((n) => INNER.includes(n)).map((n) => `${f} imports ${n} from ${i.from}`)),
    );
    expect(inner).toEqual([]);
  });

  it('the CLI prompt lists none of those inner steps as the shared core the CLI uses', () => {
    expect(SHARED_CORE.flatMap((m) => m.names.filter((n) => INNER.includes(n)).map((n) => `${m.module}: ${n}`))).toEqual([]);
  });

  it('the web builds its inputs, orders its suggestions and reads its badges through the same shared calls', () => {
    const names = (file: string, from: string) => importsOf(file).filter((i) => i.from === from).flatMap((i) => i.names);
    expect(names('src/state/PasswordsProvider.tsx', '../lib/pipeline')).toContain('inputsFor');
    expect(names('src/components/PasswordsPage.tsx', '../lib/pipeline')).toContain('presentSuggestions');
    expect(importsOf('src/components/PasswordsPage.tsx').flatMap((i) => i.names)).not.toContain('sortSuggestions');
    expect(importsOf('src/components/PasswordsPage.tsx').flatMap((i) => i.names)).not.toContain('difficultyIn');
    expect(names('src/components/SuggestionCard.tsx', '../lib/readings')).toContain('scoreReadings');
    expect(code('src/state/PasswordsProvider.tsx')).not.toMatch(/mappings:\s*appliedMappings/);
  });
});

/** The source file a relative import loads, or undefined for a package or a non-code file. */
function resolveImport(from: string, spec: string): string | undefined {
  if (!spec.startsWith('.')) return undefined;
  const base = join(ROOT, from, '..', spec.split('?')[0]!);
  for (const candidate of [base, `${base}.ts`, `${base}.tsx`, join(base, 'index.ts')]) {
    try {
      if (statSync(candidate).isFile() && /\.tsx?$/.test(candidate)) return relative(ROOT, candidate);
    } catch {
      // Not this one.
    }
  }
  return undefined;
}

/** A dynamic import() in a file, which a bundler splits into a chunk of its own. */
const dynamicImports = (file: string) => new Set([...code(file).matchAll(/import\(\s*['"]([^'"]+)['"]\s*\)/g)].map((m) => m[1]!));

/** Every source file the browser loads from these entries, following imports that are not type-only; `dynamic: false` leaves out what loads later, by import(). */
function reachable(entries: string[], dynamic = true): Set<string> {
  const seen = new Set<string>();
  const queue = [...entries];
  while (queue.length) {
    const file = queue.pop()!;
    if (seen.has(file)) continue;
    seen.add(file);
    const lazy = dynamicImports(file);
    for (const i of importsOf(file)) {
      if (i.typeOnly || (!dynamic && lazy.has(i.from) && i.names.length === 0)) continue;
      const next = resolveImport(file, i.from);
      if (next) queue.push(next);
    }
  }
  return seen;
}

/**
 * The catalogue's JSON files these entries carry: every JSON file a module
 * they reach imports, following static imports only (`dynamic: false`, what
 * loads with the entry) or every import (what can load at all).
 */
function catalogFilesFrom(entries: string[], dynamic: boolean): string[] {
  const seen = new Set<string>();
  const json = new Set<string>();
  const queue = [...entries];
  while (queue.length) {
    const file = queue.pop()!;
    if (seen.has(file)) continue;
    seen.add(file);
    const lazy = dynamicImports(file);
    for (const i of importsOf(file)) {
      if (i.typeOnly || (!dynamic && lazy.has(i.from) && i.names.length === 0)) continue;
      if (i.from.endsWith('.json') && i.from.startsWith('.')) {
        const path = relative(ROOT, join(ROOT, file, '..', i.from));
        if (path.startsWith('src/catalog/')) json.add(path.slice('src/catalog/'.length));
        continue;
      }
      const next = resolveImport(file, i.from);
      if (next) queue.push(next);
    }
  }
  return [...json].sort();
}

describe('the catalogue\'s files each front end carries', () => {
  const BASE = ['languages/en/grammar.json', 'languages/en/language.json', 'languages/en/messages/core.json', 'languages/en/swaps.json', 'languages/en/words.json', 'layouts/us-qwerty/layout.json', 'layouts/us-qwerty/typing.json', 'shared/limits.json', 'shared/measures.json', 'shared/presets.json', 'shared/scoring.json'];
  const TEP = ['languages/en/common-passwords.json', 'languages/en/messages/cli.json', 'languages/en/messages/config.json', 'languages/en/rule-text.json'];
  const WEB_ONLY = ['languages/en/messages/prompts.json', 'languages/en/messages/scoring-page.json', 'languages/en/messages/shell.json', 'languages/en/messages/web.json'];

  it('for the web app, the shell\'s words alone at first load, the base and its other messages with the catalogue, and each other domain in a chunk of its own', () => {
    expect(catalogFilesFrom(['src/main.tsx'], false)).toEqual(['languages/en/messages/shell.json']);
    expect(catalogFilesFrom(['src/catalog/web.ts'], false)).toEqual([...BASE, 'languages/en/messages/shell.json', 'languages/en/messages/web.json'].sort());
    expect(catalogFilesFrom(['src/main.tsx'], true)).toEqual([...BASE, ...TEP, ...WEB_ONLY].sort());
  });

  it('for tep and the package, the base and their domains, never the web app\'s messages', () => {
    expect(catalogFilesFrom(['src/cli/bin.ts'], true)).toEqual([...BASE, ...TEP].sort());
    expect(catalogFilesFrom(['src/lib/index.ts'], true)).toEqual([...BASE, ...TEP].sort());
    expect(catalogFilesFrom(['src/lib/zxcvbnEntry.ts'], true)).toEqual([]);
  });
});

describe('the browser bundle', () => {
  it('begins with the shell alone: no page, no catalogue, no engine and no zod load with the first file', () => {
    // What the first file carries is what stands between a visitor and the layout. A new line here is a cost to weigh.
    expect([...reachable(['src/main.tsx'], false)].sort()).toEqual([
      'src/App.tsx',
      'src/catalog/messageFormat.ts',
      'src/catalog/names.ts',
      'src/catalog/shell.ts',
      'src/catalog/store.ts',
      'src/catalog/webDomains.ts',
      'src/components/Message.tsx',
      'src/components/Needs.tsx',
      'src/components/columns.ts',
      'src/components/controls.tsx',
      'src/components/hooks.ts',
      'src/components/icons.tsx',
      'src/components/loader.ts',
      'src/components/scrollbars.ts',
      'src/frameGuard.ts',
      'src/lib/catalog.ts',
      'src/lib/messages.ts',
      'src/main.tsx',
      'src/pages.ts',
      'src/state/keyValue.ts',
    ]);
  });

  it('loads nothing that needs Node or the CLI\'s packages, though the Fun page shows the CLI\'s prompt; zod only to check a configuration or the catalogue, never yaml', () => {
    const files = reachable(['src/main.tsx']);
    expect([...files].some((f) => f.startsWith('src/cli/'))).toBe(true); // the CLI prompt draws on the CLI's pure modules
    // The app keeps its settings as one configuration in JSON, checked by the schema module; it never reads
    // YAML, so the YAML reader and yaml stay out of its chunks. The catalogue is checked by its own schema at startup.
    expect(files.has('src/lib/config/check.ts')).toBe(true);
    expect(files.has('src/catalog/schema.ts')).toBe(true);
    expect(files.has('src/lib/config/yaml.ts')).toBe(false);
    const zodAllowed = ['src/lib/config/check.ts', 'src/catalog/schema.ts'];
    const bad = [...files].flatMap((f) =>
      importsOf(f)
        .filter((i) => !i.typeOnly && /^(node:|yaml$|zod$|@clack\/)/.test(i.from) && !(zodAllowed.includes(f) && i.from === 'zod'))
        .map((i) => `${f} imports ${i.from}`),
    );
    expect(bad).toEqual([]);
    // Nor may a CLI module the browser reaches name a Node global: a process.env in output.ts would pass the import check and break the page.
    const globals = /\b(process|Buffer|__dirname|__filename)\b|\brequire\(/;
    const uses = [...files]
      .filter((f) => f.startsWith('src/cli/'))
      .flatMap((f) =>
        code(f)
          .split('\n')
          .map((line, i) => ({ line, n: i + 1 }))
          .filter(({ line }) => globals.test(line))
          .map(({ line, n }) => `${f}:${n}: ${line.trim()}`),
      );
    expect(uses).toEqual([]);
  });
});

/** The source files a file imports, type-only imports included: a type cycle still ties the modules together. */
const importedBy = (file: string) => importsOf(file).flatMap((i) => resolveImport(file, i.from) ?? []);

/** Each import cycle among these files, as the chain that closes it ("a.ts -> b.ts -> a.ts"). */
function cyclesAmong(files: readonly string[], edges: (file: string) => string[] = importedBy): string[] {
  const within = new Set(files);
  const done = new Set<string>();
  const path: string[] = [];
  const out: string[] = [];
  const visit = (file: string) => {
    const at = path.indexOf(file);
    if (at >= 0) return void out.push([...path.slice(at), file].join(' -> '));
    if (done.has(file)) return;
    path.push(file);
    for (const next of edges(file)) if (within.has(next)) visit(next);
    path.pop();
    done.add(file);
  };
  files.forEach(visit);
  return out;
}

describe('the import graph', () => {
  // A cycle, even of types only, ties modules together so neither can be read or moved alone (audit L12: once generate.ts, validation.ts and checks.ts).
  it('has no cycle in src, type-only imports included', () => {
    const files = filesUnder('src').filter((f) => !isTest(f));
    expect(files).toContain('src/lib/generate.ts');
    expect(cyclesAmong(files)).toEqual([]);
  });
});

describe('this test', () => {
  it('reads imports of every shape the code uses', () => {
    const sample = importsOf('src/state/PasswordsProvider.tsx');
    expect(sample.find((i) => i.from === '../lib/pipeline')?.names).toEqual(['inputsFor']);
    expect(sample.find((i) => i.from === 'react')?.names).toContain('createContext');
    expect(sample.find((i) => i.from === '../lib/generate')?.names).toEqual(['GeneratedSentence', 'Requirements', 'Suggestion']);
    expect(sample.find((i) => i.from === '../lib/generate')?.typeOnly).toBe(true);
    expect(resolveImport('src/components/PasswordsPage.tsx', '../lib/pipeline')).toBe('src/lib/pipeline.ts');
    expect(resolveImport('src/App.tsx', 'react')).toBeUndefined();
  });

  it('finds each import cycle as the chain that closes it, counting type-only imports', () => {
    const graph: Record<string, string[]> = { 'a.ts': ['b.ts'], 'b.ts': ['c.ts', 'd.ts'], 'c.ts': ['a.ts'], 'd.ts': [] };
    expect(cyclesAmong(Object.keys(graph), (f) => graph[f]!)).toEqual(['a.ts -> b.ts -> c.ts -> a.ts']);
    expect(cyclesAmong(['a.ts', 'b.ts', 'd.ts'], (f) => graph[f]!)).toEqual([]); // only among the files given
    // A type-only import is an edge: pipeline.ts takes only types from engine.ts, as validation.ts once did from generate.ts (audit L12).
    expect(importsOf('src/lib/pipeline.ts').find((i) => i.from === './engine')?.typeOnly).toBe(true);
    expect(importedBy('src/lib/pipeline.ts')).toContain('src/lib/engine.ts');
  });
});
