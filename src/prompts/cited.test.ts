// The two prompt documents describe the code's structure: the modules, files, functions and constants a rebuild
// would write. Every one they cite must exist, so a module moved or a constant renamed fails here instead of leaving
// the prompts describing code that is gone.

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildCliPrompt } from './cliPrompt';
import { buildSpecPrompt } from './specPrompt';

const ROOT = join(import.meta.dirname, '..', '..');

/** Every file under a folder of the repository, by its path from the root. */
function filesUnder(dir: string): string[] {
  return readdirSync(join(ROOT, dir), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? filesUnder(`${dir}/${e.name}`) : [`${dir}/${e.name}`]));
}

const SRC = filesUnder('src');
/** The source of the code, tests left out: what the prompts' names must be defined in. */
const CODE = SRC.filter((f) => /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f)).map((f) => readFileSync(join(ROOT, f), 'utf8'));

/** Whether some module exports the name: `export const|function|class|let NAME`, or NAME in an export list. */
const exported = (name: string) => {
  const declared = new RegExp(`export\\s+(?:async\\s+)?(?:const|let|function|class)\\s+${name}\\b`);
  const listed = new RegExp(`export\\s*\\{[^}]*\\b${name}\\b[^}]*\\}`);
  return CODE.some((c) => declared.test(c) || listed.test(c));
};

/** Whether the code reads the name from the environment: `env.NAME`, `env?.NAME` or `env['NAME']`. */
const fromEnvironment = (name: string) => CODE.some((c) => new RegExp(`env(?:\\??\\.${name}\\b|\\[['"]${name}['"]\\])`).test(c));

/** Whether the code has a module by the name: src/lib/random.ts is `random`, src/state/configStore.ts `configStore`. */
const isModule = (name: string) => SRC.some((f) => new RegExp(`/${name}\\.tsx?$`).test(f));

/** Whether the code names a property so: a key of a type or an object, `NAME:` or `NAME?:` (a requirement, a JSON field). */
const isProperty = (name: string) => CODE.some((c) => new RegExp(`\\b${name}\\??\\s*:`).test(c));

/** Names the prompts cite from outside the code: the yaml library's (how tep reads a file) and the DOM's. */
const NOT_THE_CODES = new Set(['parseDocument', 'stringKeys', 'scrollBy']);

/**
 * Files the prompts name that are not the repository's: what the Fun page downloads, the config file tep reads and
 * writes, and the bundle pnpm build:cli makes.
 */
const NOT_IN_REPOSITORY = new Set(['elegant-passwords-spec.md', 'tep-cli-spec.md', 'tep.yml', './tep.yml', 'dist-cli/tep.mjs']);

/** The code spans of a prompt, its list of every test by file left out (test titles are not citations). */
function spans(prompt: string): string[] {
  const [before, after = ''] = prompt.split('### Every test, by file');
  const text = before + after.slice(after.search(/^## /m));
  return [...new Set([...text.matchAll(/`([^`\n]+)`/g)].map((m) => m[1]!))];
}

/** What is wrong with one cited span, or undefined when it is not a citation or what it cites exists. */
function problem(span: string): string | undefined {
  for (const path of span.split(', ')) {
    if (/^(src|docs|build|scripts|packages)\/[\w./-]*$/.test(path)) {
      if (!existsSync(join(ROOT, path))) return `${path}: no such file or folder`;
    } else if (/^[\w./-]+\.(tsx?|mjs|json|md)$/.test(path) && !NOT_IN_REPOSITORY.has(path)) {
      // A file named without its folder, as algorithm-flow.md's tables name them: somewhere in src, or at the root.
      if (!existsSync(join(ROOT, path)) && !SRC.some((f) => f.endsWith(`/${path}`))) return `${path}: no file by that name in src`;
    }
  }
  if (/^[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)+$/.test(span) && !exported(span) && !fromEnvironment(span)) return `${span}: no module exports it, nor is it read from the environment`;
  // A call, `scoreCold(password, hint)`: a function some module exports. A name in camelCase only, so CSS's
  // `minmax(0, 1fr)` is not read as one.
  const call = /^([a-z]\w*[A-Z]\w*)\(/.exec(span);
  if (call && !exported(call[1]!)) return `${call[1]}: no module exports it`;
  // A bare name in camelCase: a module, something a module exports, or a property of the code's.
  if (/^[a-z][a-z0-9]*[A-Z]\w*$/.test(span) && !NOT_THE_CODES.has(span) && !exported(span) && !isModule(span) && !isProperty(span)) return `${span}: no module, export or property by that name`;
  return undefined;
}

describe('the prompt documents cite only what exists', () => {
  for (const [name, build] of [['the rebuild prompt', buildSpecPrompt], ['the CLI prompt', buildCliPrompt]] as const) {
    it(`${name}: every file, constant and function it names in code`, () => {
      expect(spans(build()).flatMap((s) => problem(s) ?? [])).toEqual([]);
    });
  }

  it('reads a cited file, constant or function that is gone as a problem', () => {
    expect(problem('src/lib/words.ts')).toBe('src/lib/words.ts: no such file or folder');
    expect(problem('commonPasswords.ts')).toBe('commonPasswords.ts: no file by that name in src');
    expect(problem('FIT_BUDGET')).toBe('FIT_BUDGET: no module exports it, nor is it read from the environment');
    expect(problem('slugOf(label)')).toBe('slugOf: no module exports it');
    expect(problem('settingsStore')).toBe('settingsStore: no module, export or property by that name');
    expect(problem('minmax(0, 1fr)')).toBeUndefined();
    expect(problem('configStore')).toBeUndefined();
    expect(problem('typedWords')).toBeUndefined();
    expect(problem('src/catalog/shared/limits.json')).toBeUndefined();
    expect(problem('ease.ts')).toBeUndefined();
    expect(problem('VITE_OWN_HOSTS')).toBeUndefined();
    expect(problem('scoreCold(password, hint)')).toBeUndefined();
  });
});
