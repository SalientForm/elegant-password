// The package, @salientform/elegant-passwords, as a caller gets it: built
// with packages/core's tsdown config into a scratch directory (never over
// packages/core/dist), then imported by plain Node, outside Vite and
// vitest, which resolves, generates and scores through the built files.
// Also holds the package's promise (docs/decisions.md, "The core as a package"): its type declarations
// name only the index's exports, and the main entry never loads zxcvbn.

import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import * as api from './index';
import pkg from '../../packages/core/package.json';
import rootPkg from '../../package.json';

const ROOT = new URL('../..', import.meta.url).pathname;
const dir = mkdtempSync(join(tmpdir(), 'ep-package-'));
const DIST = join(dir, 'dist');
const built = (file: string) => readFileSync(join(DIST, file), 'utf8');

beforeAll(() => {
  execFileSync('pnpm', ['exec', 'tsdown', '-c', 'packages/core/tsdown.config.ts'], { cwd: ROOT, stdio: 'pipe', env: { ...process.env, PACKAGE_OUT_DIR: DIST } });
  // The package's dependencies, as an install would put them beside it.
  symlinkSync(join(ROOT, 'node_modules'), join(dir, 'node_modules'), 'dir');
}, 120_000);
afterAll(() => rmSync(dir, { recursive: true, force: true }));

/** Runs an ES module in Node in the scratch directory and returns what it printed, parsed as JSON. */
function runInNode(script: string): unknown {
  const file = join(dir, `check-${Math.random().toString(36).slice(2)}.mjs`);
  writeFileSync(file, script);
  return JSON.parse(execFileSync(process.execPath, [file], { cwd: dir, encoding: 'utf8' }));
}

/** Every name a module's text exports: `export declare const X`, `export function X`, `export { X, type Y as Z }`. */
function exportedNames(text: string): string[] {
  const names = [...text.matchAll(/export\s+(?:declare\s+)?(?:async\s+)?(?:const|function|interface|type|class)\s+(\w+)/g)].map((m) => m[1]!);
  for (const m of text.matchAll(/export\s+(?:type\s+)?\{([^}]*)\}/g)) {
    for (const part of m[1]!.split(',')) {
      const name = part.trim().replace(/^type\s+/, '').split(/\s+as\s+/).pop()!.trim();
      if (name) names.push(name);
    }
  }
  return [...new Set(names)].sort();
}

describe('the built package', () => {
  it('resolves, generates and scores in Node through the built files alone', () => {
    const r = runInNode(`
      import { resolveConfig, generate, scorePassword, configFromYaml, TYPING_MODES } from './dist/index.mjs';
      const read = configFromYaml('version: 2\\ntyping-mode: one-handed\\nsite: short-max-16\\n');
      const resolved = resolveConfig(read.config);
      const outcome = generate(resolved.settings, { count: 3 });
      const own = generate(resolved.settings, { sentence: 'Sally eats sweets on Sundays' });
      const readings = scorePassword('Tr0ub4dor&3', '', 'ten-finger');
      console.log(JSON.stringify({
        read: read.ok, ok: resolved.ok, modes: TYPING_MODES.map((m) => m.name),
        passwords: outcome.suggestions.map((s) => ({ password: s.password, unmet: s.checks.filter((c) => !c.met).length, bits: s.bits })),
        drawn: typeof outcome.drawnBits, sentence: typeof outcome.sentence?.text,
        own: { ok: own.ok, drawn: own.drawnBits, count: own.suggestions.length },
        readings,
      }));
    `) as Record<string, any>;
    expect(r.read).toBe(true);
    expect(r.ok).toBe(true);
    expect(r.modes).toContain('one-handed');
    expect(r.passwords).toHaveLength(3);
    for (const p of r.passwords) {
      expect(p.unmet, p.password).toBe(0);
      expect(p.password.length).toBeLessThanOrEqual(16);
      expect(p.bits).toBeGreaterThan(0);
    }
    expect(r.drawn).toBe('number');
    expect(r.sentence).toBe('string');
    expect(r.own).toEqual({ ok: true, count: 1 });
    expect(r.readings).toEqual(api.scorePassword('Tr0ub4dor&3', '', 'ten-finger'));
  });

  it('reads zxcvbn through its own entry, loading the library on first use', () => {
    const r = runInNode(`
      import { zxcvbnReading } from './dist/zxcvbn.mjs';
      const reading = await zxcvbnReading('password');
      console.log(JSON.stringify({ label: reading.label, crackTime: typeof reading.crackTime }));
    `);
    expect(r).toEqual({ label: 'very weak', crackTime: 'string' });
  });

  it('declares only the index\'s exports, and the zxcvbn entry only its reading', () => {
    const indexSource = readFileSync(join(ROOT, 'src/lib/index.ts'), 'utf8');
    expect(exportedNames(built('index.d.mts'))).toEqual(exportedNames(indexSource));
    for (const name of Object.keys(api)) expect(exportedNames(built('index.d.mts'))).toContain(name);
    expect(exportedNames(built('zxcvbn.d.mts'))).toEqual(['ZxcvbnLabel', 'ZxcvbnReading', 'zxcvbnReading']);
  });

  it('keeps zxcvbn out of the main entry: neither it nor the zxcvbn entry is imported there', () => {
    const imports = (text: string) => [...text.matchAll(/^(?:import|export)\b[^;'"]*?from\s*["']([^"']+)["']|\bimport\s*\(\s*["']([^"']+)["']\s*\)/gm)].map((m) => (m[1] ?? m[2])!);
    expect(imports(built('index.mjs')).sort()).toEqual(['yaml', 'zod']);
    expect(imports(built('zxcvbn.mjs'))).toEqual(['zxcvbn']);
  });

  it('names the repository a clone is made from, in its package.json and in its README', () => {
    // The repository's name has no "s" where the product's has one: read from the clone line the root README gives.
    const clone = /git clone (https:\/\/github\.com\/[\w-]+\/[\w-]+)\.git/.exec(readFileSync(join(ROOT, 'README.md'), 'utf8'))![1]!;
    expect(pkg.repository.url).toBe(`git+${clone}.git`);
    expect(readFileSync(join(ROOT, 'packages/core/README.md'), 'utf8')).toContain(`[Elegant Passwords](${clone})`);
  });

  it('lists its dependencies as the app pins them', () => {
    expect(Object.keys(pkg.dependencies).sort()).toEqual(['yaml', 'zod', 'zxcvbn']);
    for (const [name, range] of Object.entries(pkg.dependencies)) expect(range, name).toBe(rootPkg.dependencies[name as keyof typeof rootPkg.dependencies]);
  });
});
