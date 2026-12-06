import {existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { drawProblems } from '../lib/consistency';
import { DEFAULT_REQUIREMENTS } from '../lib/generate';
import { MAX_RULES_TEXT_LENGTH, rulesTextLengthProblem } from '../lib/ruleText';
import { layerOf, parseConfig } from './config';
import { configCommand } from './configCommand';
import { fieldShape, type SelectShape } from './constraints';
import { EXIT } from './errors';
import { COUNT_AT_TERMINAL, COUNT_PIPED } from './fields';
import { main } from './main';
import { resolve } from './resolve';
import { fakeIo, flagsLayer, scratch, type Step } from './testing';
import { answersOf, modelOf, reviewLines } from './wizard';
import { FIT_FIXES_DEFAULTS } from '../lib/fitFixes';
import { serializeConfig } from './configText';

// Which fixes are found is checked here, not how fast: a search cut short by a loaded machine would find fewer.
FIT_FIXES_DEFAULTS.budgetMs = 60_000;

const dir = () => scratch('tep-config-');

async function wizard(steps: Step[], over: { cwd?: string; args?: string[]; noteWidth?: number } = {}) {
  const cwd = over.cwd ?? dir();
  const io = fakeIo({ stdinTTY: true, cwd, steps });
  if (over.noteWidth) io.prompts.noteWidth = over.noteWidth;
  const code = await main(['config', ...(over.args ?? [])], io);
  const file = join(cwd, over.args?.[0] ?? 'tep.yml');
  return { code, io, cwd, file, text: existsSync(file) ? readFileSync(file, 'utf8') : undefined };
}

const asked = (io: ReturnType<typeof fakeIo>, message: string | RegExp) => io.prompts.asked.filter((a) => (typeof message === 'string' ? a.message === message : message.test(a.message)));
const option = (io: ReturnType<typeof fakeIo>, message: string | RegExp, label: string) => asked(io, message).at(-1)!.options!.find((o) => o.label.startsWith(label))!;

/** The steps of the shortest session: a mode, a preset, the mode's options, the output as it is. */
const quick = (mode = 'Two-finger', site = 'Typical site'): Step[] => [{ select: mode }, { select: site }, { select: 'Use the' }, { select: 'Keep these' }];

describe('tep config: a new file', () => {
  it('asks the mode, the rules, the options and the output, then saves after the review', async () => {
    const { code, io, text } = await wizard([...quick(), { text: 's' }]);
    expect(code).toBe(EXIT.ok);
    expect(io.prompts.asked.map((a) => a.message)).toEqual([
      'How will you type it?',
      'The site\'s rules',
      'Options',
      `Output: ${COUNT_AT_TERMINAL} passwords at a terminal (${COUNT_PIPED} when piped), easiest to type first`,
      'Change a line (1-5), s to save, q to quit without saving',
    ]);
    expect(io.prompts.said[0]).toEqual({ kind: 'info', message: 'Writing tep.yml. Ctrl+C stops at any point without writing anything.' });
    expect(io.prompts.said.at(-1)).toEqual({ kind: 'info', message: 'Saved tep.yml. Make passwords with: tep g' });
    expect(parseConfig(text!, 'tep.yml').model).toEqual({ appMode: 'sentences', typingMode: 'two-finger', site: 'typical-site', rules: {}, options: 'preset', sentence: {}, output: {} });
    expect(text).toContain('# tep config, written by `tep config` on 2026-10-20.');
  });

  it('offers each mode with its hint, ten-finger first chosen', async () => {
    const { io } = await wizard([...quick(), { text: 'q' }]);
    const q = asked(io, 'How will you type it?')[0]!;
    expect(q.initial).toBe('ten-finger');
    expect(q.options!.map((o) => o.label)).toEqual(['Two-finger', 'Ten-finger', 'One-handed', 'Minimal-quick']);
    expect(q.options![0]!.hint).toMatch(/^One finger of each hand/);
  });

  it('writes the file named, and says how to use it', async () => {
    const { code, io, text } = await wizard([...quick(), { text: 's' }], { args: ['bank.yml'] });
    expect(code).toBe(0);
    expect(text).toContain('site: typical-site');
    expect(io.prompts.said.at(-1)!.message).toBe('Saved bank.yml. Make passwords with: tep g -c bank.yml');
  });

  it('shows every answer on a numbered review, with a sample password', async () => {
    const { io } = await wizard([...quick(), { text: 's' }]);
    const review = io.prompts.said.find((s) => s.kind === 'note')!;
    expect(review.title).toBe('Your answers, for tep.yml');
    const lines = review.message.split('\n');
    expect(lines).toEqual([
      '1  Typing mode  Two-finger',
      '2  Site rules   Typical site (12-32, A + 1 + #)',
      expect.stringMatching(/^3 {2}Options {6}the Two-finger preset: strength target Everyday \(40 bits\), shortest that meets the target off, typing comfort Balanced, keep Shift within reach off, separator a space, include a number on, minimum swaps 1, capital initials 0, two-letter words 1, made-up nouns 0, glue on$/),
      `4  Count        ${COUNT_AT_TERMINAL} at a terminal, ${COUNT_PIPED} when piped`,
      '5  Order        Difficulty',
      '',
      expect.stringMatching(/^Sample: .+ {3}Strength \d+ {2}Raw \d+ {2}Difficulty \d+ {2}Memorability \d+$/),
      expect.stringMatching(/^ {8}hint: /),
    ]);
  });

  it('wraps the review to the box, each value that runs on kept under its column', async () => {
    // As in a 56-column terminal: the box leaves 50 columns for text.
    const { io } = await wizard([...quick('One-handed', 'NIST passphrase'), { text: 's' }], { noteWidth: 50 });
    const lines = io.prompts.said.find((s) => s.kind === 'note')!.message.split('\n');
    for (const l of lines) expect(l.length, l).toBeLessThanOrEqual(50);
    const site = lines.indexOf('2  Site rules   NIST passphrase (15-64, no');
    expect(lines[site + 1]).toBe(' '.repeat(16) + 'must-haves)');
    const options = lines.findIndex((l) => l.startsWith('3  Options'));
    const passwords = lines.findIndex((l) => l.startsWith('4  Count'));
    expect(passwords - options).toBeGreaterThan(3);
    for (const l of lines.slice(options + 1, passwords)) expect(l).toMatch(/^ {16}\S/);
    const sample = lines.findIndex((l) => l.startsWith('Sample: '));
    const hint = lines.findIndex((l) => l.startsWith('        hint: '));
    for (const l of lines.slice(sample + 1, hint)) expect(l).toMatch(/^ {8}\S/);
    for (const l of lines.slice(hint + 1)) expect(l).toMatch(/^ {14}\S/); // a long hint hangs under its text
    // The answers' words are the ones the full-width review shows, in order.
    const full = (await wizard([...quick('One-handed', 'NIST passphrase'), { text: 's' }])).io.prompts.said.find((s) => s.kind === 'note')!.message.split('\n');
    const words = (ls: string[]) => ls.slice(0, ls.findIndex((l) => l.startsWith('Sample: '))).join(' ').split(/\s+/).filter(Boolean);
    expect(words(lines)).toEqual(words(full));
    // The question under it is short enough not to wrap either.
    expect(asked(io, /^Change a line/)[0]!.message).toBe('Change a line (1-5), s save, q quit');
  });

  it('q quits without writing anything', async () => {
    const { code, io, text } = await wizard([...quick(), { text: 'q' }]);
    expect(code).toBe(EXIT.ok);
    expect(text).toBeUndefined();
    expect(io.prompts.said.at(-1)!.message).toBe('Quit; nothing was written.');
  });

  it('Ctrl+C at any question is exit 130 and writes nothing', async () => {
    const { code, io, text } = await wizard([{ select: 'Two-finger' }, { cancel: true }]);
    expect(code).toBe(EXIT.interrupted);
    expect(text).toBeUndefined();
    expect(io.err()).toBe('tep config: cancelled; nothing was written.\n');
  });

  it('refuses a review answer that is not a line, s or q', async () => {
    const { io } = await wizard([...quick(), { text: 'x' }, { text: '99' }, { text: 'S' }]);
    const review = asked(io, /^Change a line/)[0]!;
    expect(review.refused).toEqual([
      { value: 'x', reason: 'Type a line number from 1 to 5, s to save or q to quit.' },
      { value: '99', reason: 'Type a line number from 1 to 5, s to save or q to quit.' },
    ]);
  });
});

describe('tep config: questions shaped by earlier answers', () => {
  const eachRule = (min: string, max: string, symbols: string, spaces: 'Allowed' | 'Not allowed'): Step[] => [{ select: 'Set each rule' }, { text: min }, { text: max }, { text: symbols }, { select: spaces }];

  it('the length questions show the range that fits, and refuse what does not, saying why', async () => {
    const { io, text } = await wizard([{ select: 'Ten-finger' }, { select: 'Set each rule' }, { text: '10' }, { text: '5' }, { text: '20' }, { text: '!@#' }, { select: 'Allowed' }, { select: '1' }, { select: '1' }, { select: '1' }, { select: 'Use the' }, { select: 'Keep' }, { text: 's' }]);
    expect(asked(io, /^Minimum length/)[0]!.message).toMatch(/^Minimum length \(1-\d+\)$/);
    const max = asked(io, /^Maximum length/)[0]!;
    const low = Number(max.message.match(/\((\d+)-128\)/)![1]);
    expect(low).toBeGreaterThanOrEqual(10);
    expect(max.refused![0]!.value).toBe('5');
    expect(max.refused![0]!.reason).toMatch(new RegExp(`^5 is too low: .*The lowest that fits is ${low}\\.$`));
    expect(parseConfig(text!, 'x').model.rules).toEqual({ 'min-length': 10, 'max-length': 20, 'min-uppercase': 1, 'min-lowercase': 0, 'min-digits': 1, 'min-symbols': 1, symbols: '!@#', spaces: true });
  });

  it('a question with one choice left is stated, not asked, with why', async () => {
    const { io, text } = await wizard([{ select: 'Ten-finger' }, ...eachRule('12', '32', '', 'Allowed'), { select: '1' }, { select: '1' }, { select: 'Use the' }, { select: 'Keep' }, { text: 's' }]);
    expect(asked(io, 'Required symbols')).toEqual([]);
    expect(io.prompts.said).toContainEqual({
      kind: 'info',
      message: 'Required symbols: 0, the only choice left: the others are ruled out (a symbol is required, but no symbols are allowed (from your answer for allowed symbols)).',
    });
    expect(parseConfig(text!, 'x').model.rules['min-symbols']).toBe(0);
  });

  it('refuses symbols that are not keyboard symbols, saying which', async () => {
    const { io } = await wizard([{ select: 'Ten-finger' }, { select: 'Set each rule' }, { text: '12' }, { text: '32' }, { text: '!a' }, { text: '!!' }, { text: '!@' }, { select: 'Allowed' }, { select: '1' }, { select: '1' }, { select: '1' }, { select: 'Use the' }, { select: 'Keep' }, { text: 'q' }]);
    expect(asked(io, /^Allowed symbols/)[0]!.refused).toEqual([
      { value: '!a', reason: 'The symbols cannot include the letter "a": the letter "a" is not a symbol; letters and digits are always allowed, so list only symbols.' },
      { value: '!!', reason: 'The symbols lists "!" twice.' },
    ]);
  });

  it('a separator the rules forbid is shown but cannot be picked, with the answer that rules it out', async () => {
    const { io } = await wizard([
      { select: 'Ten-finger' },
      { select: 'No spaces' },
      { select: 'Set each option' },
      { select: 'Everyday' },
      { select: 'Off' },
      { select: 'Balanced' },
      { select: 'On' },
      { select: 'Off' },
      { select: 'On' },
      { select: 'Auto' },
      { select: 'On' },
      { select: '2' },
      { select: '0' },
      { select: '0' },
      { select: '0' },
      { select: 'Off' },
      { select: 'Keep' },
      { text: 'q' },
    ]);
    const space = option(io, 'Separator', 'Space');
    expect(space.disabled).toBe(true);
    expect(space.hint).toBe('not allowed: The separator is a space, but spaces are not allowed (from your answer for spaces)');
  });

  it('a strength the rules cannot reach is a warning, not a block: it can be chosen', async () => {
    const steps: Step[] = [{ select: 'Ten-finger' }, { select: 'Short max (16)' }, { select: 'Set each option' }, { select: 'Strong' }];
    const { io } = await wizard([...steps, { cancel: true }]);
    const strong = option(io, 'Strength target', 'Strong');
    expect(strong.disabled).toBeUndefined();
    expect(strong.hint).toMatch(/^warning: these rules reach at most [\d.]+ bits with your answers so far and the Ten-finger preset for the rest, so you would get the strongest they allow$/);
    expect(option(io, 'Strength target', 'Another number').disabled).toBeUndefined();
  });

  it('any number of bits can be given instead of a preset', async () => {
    const steps: Step[] = [{ select: 'Ten-finger' }, { select: 'Typical site' }, { select: 'Set each option' }, { select: 'Another number' }, { text: '300' }, { text: '45' }];
    const { io } = await wizard([...steps, { cancel: true }]);
    expect(asked(io, /^Strength target, in bits/)[0]!.refused).toEqual([{ value: '300', reason: '300 is out of range: it must be from 0 to 256.' }]);
  });

  it('the review warns when the target is out of reach, naming the lines', async () => {
    const { io } = await wizard([{ select: 'Ten-finger' }, { select: 'Short max (16)' }, { select: 'Set each option' }, { select: 'Strong' }, ...Array(11).fill({ select: '' }).map((_, i) => ({ select: ['Off', 'Balanced', 'On', 'Off', 'On', 'Auto', 'On', '2', '0', '0', '0', 'Off'][i]! })).slice(0, 11), { select: 'Off' }, { select: 'Keep' }, { text: 'q' }]);
    const review = io.prompts.said.find((s) => s.kind === 'note')!.message;
    expect(review).toMatch(/Warning: The strength target, Strong \(50 bits\), is out of reach: these rules allow at most [\d.]+ bits/);
    expect(review).toMatch(/or lower the target \(line \d+\)\./);
  });
});

describe('tep config: Esc means back', () => {
  it('while changing a line, goes back to the review with the line unchanged; Ctrl+C there still stops', async () => {
    const { code, io, text } = await wizard([...quick(), { text: '1' }, { escape: true }, { text: 's' }]);
    expect(code).toBe(EXIT.ok);
    expect(io.prompts.said).toContainEqual({ kind: 'info', message: 'Back to the review; line 1 is unchanged.' });
    expect(text).toContain('\ntyping-mode: two-finger'); // the mode question was left with Esc: the answer stands
    const stopped = await wizard([...quick(), { text: '1' }, { cancel: true }]);
    expect(stopped.code).toBe(EXIT.interrupted);
    expect(stopped.text).toBeUndefined();
  });

  it('at the review itself, leaves without saving, like q; during the first questions it stops like Ctrl+C', async () => {
    const out = await wizard([...quick(), { escape: true }]);
    expect(out.code).toBe(EXIT.ok);
    expect(out.text).toBeUndefined();
    expect(out.io.prompts.said.at(-1)!.message).toBe('Quit; nothing was written.');
    const early = await wizard([{ select: 'Two-finger' }, { escape: true }]);
    expect(early.code).toBe(EXIT.interrupted);
    expect(early.io.err()).toBe('tep config: cancelled; nothing was written.\n');
  });
});

describe('tep config: what it writes', () => {
  it('leaves out the options the typing mode has no use for, so tep g never warns about its own file', async () => {
    const answers = { ...answersOf({ typingMode: 'two-finger', site: 'typical-site', rules: {}, options: 'preset', sentence: {}, output: {} }), optionsHow: 'each' as const, options: {} };
    const model = modelOf(answers);
    expect(Object.keys(model.options)).not.toContain('avoid-pinky'); // two index fingers have no pinky to stretch
    expect(Object.keys(model.options)).toContain('comfort');
    const r = resolve(layerOf(parseConfig(serializeConfig(model, '2026-10-20'), 'tep.yml')), flagsLayer({}), { tty: true });
    expect(r.warnings).toEqual([]);
  });
});

describe('tep config: pasted rules', () => {
  /** Rules whose counts need more characters than the maximum: a contradiction, whatever the sentence. */
  const TOO_MANY = '8-10 characters, at least 4 uppercase, at least 4 digits, at least 4 symbols, no spaces';

  it('names each rule it cannot keep as it is dropped, and lists them on the review', async () => {
    // "at least 4 symbols" cannot be met in 10 characters with 4 uppercase letters and 4 digits: tep says so instead of quietly writing 0.
    const { code, io, text } = await wizard([{ select: 'Ten-finger' }, { select: 'Paste' }, { text: TOO_MANY }, { text: '8' }, { text: '10' }, { text: '!@#$%' }, { select: 'Not allowed' }, { select: '4' }, { select: '4' }, { first: true }]);
    expect(code).toBe(EXIT.ok); // the first allowed answer everywhere after that, then q at the review
    expect(text).toBeUndefined();
    const warn = io.prompts.said.find((s) => s.kind === 'warn' && /^Dropped the pasted rule for/.test(s.message));
    expect(warn?.message).toMatch(/^Dropped the pasted rule for required symbols, 4: .+\. tep's passwords will not meet it; check what the site accepts\.$/);
    const review = io.prompts.said.find((s) => s.kind === 'note');
    expect(review?.message).toMatch(/Dropped: required symbols 4 \(the pasted rules asked for it\): /);
  });

  it('reads them, says how, and keeps the rest from the Typical site', async () => {
    const { io, text } = await wizard([{ select: 'Ten-finger' }, { select: 'Paste' }, { text: '' }, { text: 'hello' }, { text: 'Must be 8-20 characters and include at least one number' }, { select: 'Use the' }, { select: 'Keep' }, { text: 's' }]);
    const paste = asked(io, 'Paste the site\'s rules (one line)')[0]!;
    expect(paste.refused!.map((r) => r.reason)).toEqual(['Paste the rules, or press Ctrl+C to stop.', expect.stringMatching(/^No password rules found in that\./)]);
    expect(io.prompts.said).toContainEqual({ kind: 'info', message: expect.stringMatching(/^Read as: 8-20 characters/) });
    expect(parseConfig(text!, 'x').model.rules).toMatchObject({ 'min-length': 8, 'max-length': 20, 'min-uppercase': 1, symbols: DEFAULT_REQUIREMENTS.allowedSymbols });
  });

  it('names what it cannot keep, drops it, and refuses text with nothing it can keep', async () => {
    const { io, text } = await wizard([{ select: 'Ten-finger' }, { select: 'Paste' }, { text: 'exactly 300 characters' }, { text: '8-20 characters, no digits, at least 2 lowercase letters' }, { select: 'Use the' }, { select: 'Keep' }, { text: 's' }]);
    const paste = asked(io, 'Paste the site\'s rules (one line)')[0]!;
    expect(paste.refused!.map((r) => r.reason)).toEqual(['Nothing in that can be kept: exactly 300 characters: this tool makes at most 128.']);
    expect(io.prompts.said).toContainEqual({ kind: 'info', message: 'Read as: 8-20 characters; 2 lowercase letters.' });
    expect(io.prompts.said).toContainEqual({ kind: 'warn', message: 'Dropped, as this tool cannot keep it: no digits: this tool cannot leave digits out.' });
    expect(parseConfig(text!, 'x').model.rules).toMatchObject({ 'min-length': 8, 'max-length': 20, 'min-lowercase': 2 });
  });

  it('refuses a paste past the core\'s cap whole and asks again; keeps "3 of 4" as three named kinds', async () => {
    const long = `8-20 characters ${'x'.repeat(MAX_RULES_TEXT_LENGTH)}`;
    const { io, text } = await wizard([{ select: 'Ten-finger' }, { select: 'Paste' }, { text: long }, { text: '8-20 characters, at least 3 of: uppercase, lowercase, numbers, symbols' }, { select: 'Use the' }, { select: 'Keep' }, { text: 's' }]);
    const paste = asked(io, 'Paste the site\'s rules (one line)')[0]!;
    expect(paste.refused!.map((r) => r.reason)).toEqual([rulesTextLengthProblem(long)]);
    expect(io.prompts.said).toContainEqual({ kind: 'info', message: 'Read as: 8-20 characters; at least 3 of uppercase, lowercase, digits and symbols (kept as an uppercase letter, a lowercase letter and a digit).' });
    expect(parseConfig(text!, 'x').model.rules).toMatchObject({ 'min-length': 8, 'max-length': 20, 'min-uppercase': 1, 'min-lowercase': 1, 'min-digits': 1 });
  });

  it('rules that do not fit together: says why, then asks each rule from the text\'s values', async () => {
    const { io } = await wizard([{ select: 'Ten-finger' }, { select: 'Paste' }, { text: TOO_MANY }, { cancel: true }]);
    expect(io.prompts.said).toContainEqual({ kind: 'warn', message: expect.stringMatching(/^Those rules do not fit together: 4 uppercase letters, 4 digits and 4 symbols need at least 12 characters, more than the maximum length of 10.*Asking each rule, starting from what the text said where that fits; a rule that cannot be kept is named as it is dropped\.$/) });
    expect(asked(io, /^Minimum length/)[0]!.initial).toBe('8');
  });

  it('rules no sentence can be drawn for are kept, with a warning on the review and a fitted sample', async () => {
    const { code, io } = await wizard([{ select: 'Ten-finger' }, { select: 'Paste' }, { text: 'Must be 4-6 characters' }, { first: true }]);
    expect(code).toBe(EXIT.ok);
    expect(io.prompts.said.filter((s) => s.kind === 'warn')).toEqual([]); // no contradiction: nothing asked again, nothing dropped
    expect(asked(io, /^Minimum length/)).toEqual([]);
    const review = io.prompts.said.find((s) => s.kind === 'note')!.message;
    expect(review).toMatch(/Warning: no sentence tep draws fits these answers, so the nearest is drawn and fitted to them\. No made-up sentence fits between 4 and 6 characters/);
    expect(review).toMatch(/Sample: \S{4,6} /);
  });
});

describe('tep config: answers tep g can make no passwords from', () => {
  it('says why on the review, with the lines that would fix it, and does not save', async () => {
    // 4 uppercase letters and 4 digits fit in 10 characters on paper, but even the nearest sentence, compressed, makes 11.
    const steps: Step[] = [{ select: 'Ten-finger' }, { select: 'Set each rule' }, { text: '8' }, { text: '10' }, { text: DEFAULT_REQUIREMENTS.allowedSymbols }, { select: 'Not allowed' }, { select: '4' }, { select: '4' }, { select: '0' }, { select: 'Use the' }, { select: 'Keep' }, { text: 's' }, { text: 'q' }];
    const { code, io, text } = await wizard(steps);
    expect(code).toBe(EXIT.ok);
    expect(text).toBeUndefined();
    const review = io.prompts.said.find((s) => s.kind === 'note')!.message.replace(/\s+/g, ' ');
    expect(review).toContain('Problem: tep g can make no passwords from these answers. Even compressed, the sentence makes 11 characters, over the 10 maximum.');
    expect(review).toContain('Any one of these makes passwords:');
    expect(review).toContain('Set the separator to none (line 11).');
    expect(review).toContain('Raise the maximum length to 11 (line 4).');
    expect(review).not.toMatch(/Sample:|no sentence tep draws fits/); // the problem says what to change; the drawing warning would only add a second answer
    expect(io.prompts.said).toContainEqual({ kind: 'error', message: 'Not saved: tep g could make no passwords from these answers. Change one of the lines named under Problem, then save.' });
  });
});

describe('tep config: a contradiction that gets through is a bug, said at once', () => {
  it('says so, then asks again with that choice ruled out', async () => {
    // A broken shaper that offers every separator: the wizard must catch what it lets through.
    const broken = ((f, a, where, defaults) => {
      const shape = fieldShape(f, a, where, defaults);
      if (shape.kind !== 'select') return shape;
      return { ...shape, choices: (shape as SelectShape<unknown>).choices.map(({ blocked, ...c }) => (void blocked, c)) };
    }) as typeof fieldShape;
    const steps: Step[] = [{ select: 'Ten-finger' }, { select: 'No spaces' }, { select: 'Set each option' }, { select: 'Everyday' }, { select: 'Off' }, { select: 'Balanced' }, { select: 'On' }, { select: 'Off' }, { select: 'On' }, { select: 'Space' }, { select: 'Auto' }, { cancel: true }];
    const io = fakeIo({ stdinTTY: true, cwd: dir(), steps });
    const code = await configCommand([], io, { fieldShape: broken }).catch(() => 130);
    expect(code).toBe(130);
    const bug = io.prompts.said.find((s) => s.kind === 'error')!;
    expect(bug.message).toBe(
      `Separator: Space contradicts your other answers: The separator is a space, but spaces are not allowed (from your answer for spaces). This is a bug in tep: the question should not have offered it. Please report it at https://github.com/SalientForm/elegant-password/issues. Pick something else.`,
    );
    const again = asked(io, 'Separator');
    expect(again).toHaveLength(2);
    expect(again[1]!.options!.find((o) => o.label === 'Space')).toMatchObject({ disabled: true, hint: 'not allowed: it contradicts your other answers (a bug in tep)' });
  });
});

describe('tep config: the review', () => {
  it('changes a line, shaped by every other line, then returns to the review', async () => {
    const { text } = await wizard([...quick(), { text: '1' }, { select: 'One-handed' }, { text: 's' }]);
    expect(parseConfig(text!, 'x').model.typingMode).toBe('one-handed');
  });

  it('names the line that rules a choice out', async () => {
    const steps: Step[] = [
      { select: 'Ten-finger' },
      { select: 'No spaces' },
      { select: 'Set each option' },
      ...['Everyday', 'Off', 'Balanced', 'On', 'Off', 'On', 'Auto', 'On', '2', '0', '0', '0', 'Off'].map((s) => ({ select: s })),
      { select: 'Keep' },
    ];
    const first = await wizard([...steps, { text: 'q' }]);
    const lines = first.io.prompts.said.find((s) => s.kind === 'note')!.message.split('\n');
    const separatorLine = Number(lines.find((l) => /^\s*\d+\s+Separator/.test(l))!.trim().split(/\s+/)[0]);
    const { io } = await wizard([...steps, { text: String(separatorLine) }, { select: 'Auto' }, { text: 'q' }]);
    expect(option(io, 'Separator', 'Space').hint).toBe('not allowed: The separator is a space, but spaces are not allowed (see line 2)');
  });

  it('a line no other choice fits cannot be changed: says which line holds it', async () => {
    const steps: Step[] = [{ select: 'Ten-finger' }, { select: 'Set each rule' }, { text: '12' }, { text: '32' }, { text: '' }, { select: 'Allowed' }, { select: '1' }, { select: '1' }, { select: 'Use the' }, { select: 'Keep' }];
    const first = await wizard([...steps, { text: 'q' }]);
    const lines = first.io.prompts.said.find((s) => s.kind === 'note')!.message.split('\n');
    const symbolsLine = Number(lines.find((l) => /Required symbols/.test(l))!.trim().split(/\s+/)[0]);
    const { io } = await wizard([...steps, { text: String(symbolsLine) }, { text: 'q' }]);
    expect(io.prompts.said).toContainEqual({
      kind: 'warn',
      message: expect.stringMatching(new RegExp(`^Line ${symbolsLine} cannot be changed: every other choice contradicts another line\\. A symbol is required, but no symbols are allowed \\(see line \\d+\\)\\. Change that line first\\.$`)),
    });
  });

  it('changing the mode keeps options set one by one unless asked, and offers the new preset only if it fits', async () => {
    const steps: Step[] = [{ select: 'Ten-finger' }, { select: 'Typical site' }, { select: 'Set each option' }, ...['Everyday', 'Off', 'Balanced', 'On', 'Off', 'On', 'Auto', 'On', '2', '0', '0', '0', 'Off'].map((s) => ({ select: s })), { select: 'Keep' }];
    const kept = await wizard([...steps, { text: '1' }, { select: 'Two-finger' }, { confirm: false }, { text: 's' }]);
    expect(parseConfig(kept.text!, 'x').model).toMatchObject({ typingMode: 'two-finger', options: expect.objectContaining({ swaps: 2 }) });
    const taken = await wizard([...steps, { text: '1' }, { select: 'Two-finger' }, { confirm: true }, { text: 's' }]);
    expect(parseConfig(taken.text!, 'x').model).toMatchObject({ typingMode: 'two-finger', options: 'preset' });
  });

  it('switching options from the preset to one by one starts from the preset\'s values', async () => {
    const { io } = await wizard([...quick(), { text: '3' }, { select: 'Set each option' }, { text: 'q' }]);
    const after = io.prompts.said.filter((s) => s.kind === 'note')[1]!.message;
    expect(after).toMatch(/Options\s+set one by one:/);
    expect(after).toMatch(/Separator\s+a space/);
  });
});

describe('tep config: an existing file', () => {
  it('opens on the review with its answers, and asks before overwriting', async () => {
    const cwd = dir();
    writeFileSync(join(cwd, 'tep.yml'), 'version: 1\nmode: quick\nsite: no-spaces\n');
    const { code, io, text } = await wizard([{ text: 's' }, { confirm: true }], { cwd });
    expect(code).toBe(0);
    expect(io.prompts.said[0]!.message).toBe('Editing tep.yml: every answer is below, ready to change.');
    expect(asked(io, /^Overwrite tep\.yml\? Comments added to it by hand are not kept\.$/)).toHaveLength(1);
    expect(parseConfig(text!, 'x').model).toMatchObject({ typingMode: 'quick', site: 'no-spaces' });
  });

  it('saves a version 1 file it opened as version 2, the same settings under the new names', async () => {
    const cwd = dir();
    writeFileSync(join(cwd, 'tep.yml'), 'version: 1\nmode: quick\nsite: no-spaces\n');
    const { text } = await wizard([{ text: 's' }, { confirm: true }], { cwd });
    expect(text).toMatch(/^version: 2\napp-mode: sentences +# .*\ntyping-mode: quick +# /m);
    expect(text).not.toMatch(/^mode:/m);
    expect(parseConfig(text!, 'x').model).toMatchObject({ appMode: 'sentences', typingMode: 'quick', site: 'no-spaces' });
  });

  it('no to overwriting goes back to the review', async () => {
    const cwd = dir();
    writeFileSync(join(cwd, 'tep.yml'), 'version: 1\nmode: quick\n');
    const { text } = await wizard([{ text: 's' }, { confirm: false }, { text: 'q' }], { cwd });
    expect(text).toBe('version: 1\nmode: quick\n');
  });

  it('keeps the sentence options and swaps it does not ask about', async () => {
    const cwd = dir();
    writeFileSync(join(cwd, 'tep.yml'), 'version: 1\nsentence:\n  shrink: ends\nswaps:\n  off: [a>@]\n');
    const { text } = await wizard([{ text: 's' }, { confirm: true }], { cwd });
    expect(parseConfig(text!, 'x').model).toMatchObject({ sentence: { shrink: 'ends' }, swaps: { disabled: ['a>@'], custom: [] } });
  });

  it('a file that contradicts itself is named, and asked again from where it stops fitting', async () => {
    const cwd = dir();
    writeFileSync(join(cwd, 'tep.yml'), 'version: 1\nrules:\n  min-length: 20\n  max-length: 16\n');
    const { io } = await wizard([{ select: 'Typical site' }, { select: 'Use the' }, { select: 'Keep' }, { text: 's' }, { confirm: true }], { cwd });
    expect(io.prompts.said).toContainEqual({
      kind: 'warn',
      message: 'tep.yml contradicts itself: The minimum length (20) is above the maximum length (16). Asking the site\'s rules again, starting from the file\'s values where they fit.',
    });
  });

  it('a file it cannot read is exit 4, and is not overwritten', async () => {
    const cwd = dir();
    writeFileSync(join(cwd, 'tep.yml'), 'version: 1\nrules:\n  max-lenght: 3\n');
    const { code, io, text } = await wizard([], { cwd });
    expect(code).toBe(EXIT.config);
    expect(io.err()).toContain('tep config does not overwrite a file it cannot read: fix tep.yml, or move it aside and run tep config again.');
    expect(text).toBe('version: 1\nrules:\n  max-lenght: 3\n');
  });

  it('answersOf reads a file the way tep g does', () => {
    const model = parseConfig('version: 1\nmode: two-finger\nrules:\n  max-length: 20\noptions:\n  swaps: 3\n', 'x').model;
    const a = answersOf(model);
    const g = resolve(layerOf({ model, lines: {}, file: 'x' }), flagsLayer({}), { tty: true }).generation.req;
    expect(reviewLines(a).length).toBeGreaterThan(10);
    expect(drawProblems(g)).toEqual([]);
    expect(a.rules['max-length']).toBe(20);
    expect(a.options.swaps).toBe(3);
  });
});

describe('tep config: the command line', () => {
  it('needs a terminal', async () => {
    const io = fakeIo({ stdinTTY: false });
    expect(await main(['config'], io)).toBe(EXIT.usage);
    expect(io.err()).toBe('tep config: error: it asks questions, so it needs a terminal, and stdin is not one.\n  Run it in a terminal, or write tep.yml by hand: "tep help config" shows the format, and tep g checks it.\n');
  });

  it('takes one file name, and no flags but --help', async () => {
    const two = fakeIo({ stdinTTY: true });
    expect(await main(['config', 'a.yml', 'b.yml'], two)).toBe(EXIT.usage);
    expect(two.err()).toContain('it takes one file name; found 2: a.yml b.yml.');
    const flag = fakeIo({ stdinTTY: true });
    expect(await main(['config', '--force'], flag)).toBe(EXIT.usage);
    expect(flag.err()).toContain('unknown flag --force.');
    const help = fakeIo({ stdinTTY: true });
    expect(await main(['config', '--help'], help)).toBe(EXIT.ok);
    expect(help.out()).toMatch(/^Usage: tep config \[file\]/);
  });

  it('refuses a directory, or a file in a directory that does not exist', async () => {
    const cwd = dir();
    mkdirSync(join(cwd, 'sub'));
    const d = fakeIo({ stdinTTY: true, cwd });
    expect(await main(['config', 'sub'], d)).toBe(EXIT.config);
    expect(d.err()).toContain('sub is a directory, not a config file.');
    const missing = fakeIo({ stdinTTY: true, cwd });
    expect(await main(['config', 'no/such/x.yml'], missing)).toBe(EXIT.config);
    expect(missing.err()).toContain('no/such/x.yml cannot be written: the directory no/such does not exist.');
  });
});

it('keeps an explicit two-finger override across a wizard save', () => {
  const loaded = parseConfig('version: 2\ntyping-mode: two-finger\noptions:\n  avoid-pinky: true\n', 'before');
  const saved = parseConfig(serializeConfig(modelOf(answersOf(loaded.model)), '2026-12-06'), 'after');
  expect(saved.model.options).toMatchObject({ 'avoid-pinky': true });
  const settings = (file: typeof loaded) => resolve(layerOf(file), flagsLayer({}), { tty: true }).generation;
  expect(settings(saved)).toEqual(settings(loaded));
});
