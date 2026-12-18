// The prose scan: every sentence the app and tep show is a message of the
// catalogue, so none is left in the code. It parses each file of the core
// and the front ends (src/lib, src/cli, src/components, src/state,
// src/prompts, src/App.tsx, src/pages.ts, src/frameGuard.ts) and fails on any string
// literal, template literal or JSX text of two or more words, apart from
// what stays English (src/catalog/README.md, "What stays English"):
//
// - test files, and tep's test support (src/cli/testing.ts, which only tests
//   import);
// - types: a string type is an identifier the code compares, never shown;
// - developer errors: the text of a new Error, TypeError or RangeError (a
//   caller's mistake or a broken invariant, read in a stack trace);
// - class names (a className, a *Class attribute or a className property or
//   parameter) and a link's rel;
// - command names and examples (`tep config [file]`): identifiers, not words;
// - ALLOWED below, each with its reason.
//
// TypeScript 7's compiler is native and has no in-process parser, so the
// files are read with Vite's (oxc, through rolldown), which reads TypeScript
// and JSX.

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { parseSync } from 'vite';
import { describe, expect, it } from 'vitest';

const ROOT = new URL('../..', import.meta.url).pathname;

/** Where the code that says things lives. */
const SCANNED = ['src/lib', 'src/cli', 'src/components', 'src/state', 'src/prompts', 'src/App.tsx', 'src/pages.ts', 'src/frameGuard.ts'];

/** Files that are not shown to anyone: tests, and the CLI's test support. */
const skipped = (file: string) => /\.test\.tsx?$/.test(file) || file === 'src/cli/testing.ts';

/**
 * Text that stays English, by file, each with why. Template literals are
 * written with `{}` for each placeholder.
 */
const ALLOWED: Readonly<Record<string, readonly string[]>> = {
  // The kinds of a move an ease swap removes: identifiers compared in code, worded by core.ease.removed.*.
  'src/lib/ease.ts': ['same finger', 'long reach'],
  // zxcvbn's estimator name, stored with each reading to tell an old one from a new one, and its stored labels.
  'src/lib/zxcvbnReading.ts': ['zxcvbn {}, offline slow hashing (10^4 guesses/s)', 'very weak'],
  // The error page: it also shows a catalogue that failed its check, when there is no message to read.
  'src/App.tsx': [
    'Elegant Passwords hit an unexpected error',
    'Something went wrong',
    'This is a bug in the app, not a problem with your settings. Nothing has been sent anywhere. Starting again forgets the passwords on screen and the sentences in this tab; My list and your settings stay.',
    'Forget this session and reload',
    'Reload the page',
  ],
  // tep's catalogue failing its check (there is no catalogue to read) and the last-resort report of a bug.
  'src/cli/main.ts': [
    "tep's configuration library is not valid, so tep cannot start.",
    'This is a bug in tep: please report it at {}.',
    '{} something went wrong inside tep: this is a bug.\n  {}\n  Please report it at {} with the command you ran.\n',
  ],
  // Class names, passed to a helper that sets them.
  'src/components/RequirementsForm.tsx': ['field inline'],
};

/** Two or more words. */
const PROSE = /\p{L}+\s+\p{L}+/u;

function filesUnder(path: string): string[] {
  const abs = join(ROOT, path);
  if (!statSync(abs).isDirectory()) return [path];
  return readdirSync(abs).flatMap((name) => filesUnder(relative(ROOT, join(abs, name))));
}

type Node = { type: string; start: number; [key: string]: unknown };
const isNode = (v: unknown): v is Node => typeof v === 'object' && v !== null && typeof (v as Node).type === 'string';

/** A name: an identifier's, a JSX attribute's or a property key's. */
const nameOf = (n: unknown): string | undefined => {
  if (!isNode(n)) return undefined;
  if (n.type === 'Identifier' || n.type === 'JSXIdentifier') return n.name as string;
  if (n.type === 'Literal' && typeof n.value === 'string') return n.value;
  if (n.type === 'MemberExpression') return nameOf(n.property);
  return undefined;
};

const CLASS_NAME = /^(className|rel|\w+Class)$/;
const DEVELOPER_ERRORS = new Set(['Error', 'TypeError', 'RangeError']);

/** Whether text with these ancestors (outermost first) stays English by where it is. */
function inPlaceThatStays(ancestors: readonly Node[]): boolean {
  return ancestors.some((a) => {
    if (a.type.startsWith('TS')) return true; // a type
    if (a.type === 'NewExpression') return DEVELOPER_ERRORS.has(nameOf(a.callee) ?? '');
    if (a.type === 'JSXAttribute' || a.type === 'Property') return CLASS_NAME.test(nameOf(a.type === 'JSXAttribute' ? a.name : a.key) ?? '');
    if (a.type === 'AssignmentPattern' || a.type === 'AssignmentExpression') return CLASS_NAME.test(nameOf(a.left) ?? '');
    return false;
  });
}

/** Every text of two or more words in a file's code that is not in a place that stays English: its line and text. */
function proseIn(file: string, code: string): { line: number; text: string }[] {
  const { program, errors } = parseSync(file, code, { lang: file.endsWith('.tsx') ? 'tsx' : 'ts' });
  if (errors.length) throw new Error(`${file} does not parse: ${errors[0]!.message}`);
  const found: { line: number; text: string }[] = [];
  const visit = (n: Node, ancestors: Node[]) => {
    let text: string | undefined;
    if (n.type === 'Literal' && typeof n.value === 'string') text = n.value;
    else if (n.type === 'TemplateLiteral') text = (n.quasis as Node[]).map((q) => (q.value as { cooked: string | null; raw: string }).cooked ?? (q.value as { raw: string }).raw).join('{}');
    else if (n.type === 'JSXText') text = (n.value as string).replace(/\s+/g, ' ').trim();
    if (text !== undefined) {
      if (PROSE.test(text) && !/^tep( |$)/.test(text) && !inPlaceThatStays(ancestors)) found.push({ line: code.slice(0, n.start).split('\n').length, text });
      if (n.type !== 'TemplateLiteral') return;
    }
    const within = [...ancestors, n];
    for (const [key, value] of Object.entries(n)) {
      if (key === 'parent') continue;
      if (Array.isArray(value)) for (const v of value) isNode(v) && visit(v, within);
      else if (isNode(value)) visit(value, within);
    }
  };
  visit(program as unknown as Node, []);
  return found;
}

describe('the prose scan', () => {
  it('finds no English prose in the code outside the catalogue', () => {
    const files = SCANNED.flatMap(filesUnder).filter((f) => /\.tsx?$/.test(f) && !skipped(f));
    expect(files.length).toBeGreaterThan(80);
    const left = files.flatMap((file) => {
      const allowed = ALLOWED[file] ?? [];
      return proseIn(file, readFileSync(join(ROOT, file), 'utf8'))
        .filter(({ text }) => !allowed.includes(text))
        .map(({ line, text }) => `${file}:${line} ${JSON.stringify(text)}`);
    });
    expect(left, 'a sentence the app or tep shows belongs in a message file (src/catalog/README.md, "Messages")').toEqual([]);
  });

  it('allows nothing that is not there', () => {
    const stale = Object.entries(ALLOWED).flatMap(([file, texts]) => {
      const there = proseIn(file, readFileSync(join(ROOT, file), 'utf8')).map((p) => p.text);
      return texts.filter((t) => !there.includes(t)).map((t) => `${file}: ${JSON.stringify(t)}`);
    });
    expect(stale).toEqual([]);
  });

  it('catches a sentence in a string, a template, JSX text and an attribute, and passes the places that stay English', () => {
    const found = proseIn(
      'src/components/Planted.tsx',
      [
        "const a = 'Your password is too short';",
        'const b = `Pick ${n} more words`;',
        'export const C = () => <p title="Close the panel">Nothing here yet</p>;',
        "const d = <div className={x ? 'panel open' : 'panel'} />;",
        "const e = { className: 'badge pending' };",
        "throw new RangeError('a caller passed a bad length');",
        "type K = 'same finger' | 'long reach';",
        "const f = ['tep config [file]', 'web.card.label', 'one'];",
      ].join('\n'),
    );
    expect(found).toEqual([
      { line: 1, text: 'Your password is too short' },
      { line: 2, text: 'Pick {} more words' },
      { line: 3, text: 'Close the panel' },
      { line: 3, text: 'Nothing here yet' },
    ]);
    // A RequirementsError is shown, so its words are a message.
    expect(proseIn('src/lib/x.ts', "throw new RequirementsError('Too short by far');")).toEqual([{ line: 1, text: 'Too short by far' }]);
  });
});
