// The package's API (packages/core/README.md), through its one entry, src/lib/index.ts.
// That tep resolves a configuration to the same settings is held in
// src/cli/resolve.test.ts, since the core's tests do not reach the CLI.

import { describe, expect, it } from 'vitest';
import * as api from './index';
import { defaultRequirements } from './generate';

import { difficultyIn } from './difficulty';
import { scoreCold } from './score';
import { rawBits, strengthBits } from './strength';
import { scoreReadings } from './readings';
import { limits } from './catalog';

const {
  APP_MODES,
  CONFIG_VERSION,
  DEFAULT_CONFIG,
  FIELDS,
  SITE_PRESETS,
  STRENGTH_PRESETS,
  TYPING_MODES,
  configFromYaml,
  configToYaml,
  generate,
  readRulesText,
  resolveConfig,
  scorePassword,
} = api;

/** Settings for a configuration that must resolve. */
function settingsFor(config: unknown) {
  const r = resolveConfig(config);
  if (!r.ok) throw new Error(JSON.stringify(r.problems));
  return r;
}

describe('the index', () => {
  it('exports only the names the package README gives, and the zxcvbn reading is not one of them', () => {
    expect(Object.keys(api).sort()).toEqual(
      ['APP_MODES', 'CONFIG_VERSION', 'CatalogError', 'DEFAULT_CONFIG', 'FIELDS', 'SITE_PRESETS', 'STRENGTH_PRESETS', 'TYPING_MODES', 'configFromYaml', 'configToYaml', 'generate', 'loadCatalog', 'loadDomains', 'readRulesText', 'resolveConfig', 'scorePassword', 'useCatalog'].sort(),
    );
  });
});

describe('the choices', () => {
  it('name the modes and presets as a configuration does', () => {
    expect(APP_MODES.map((m) => m.name)).toEqual(['sentences']);
    expect(TYPING_MODES.map((m) => m.name)).toEqual(['two-finger', 'ten-finger', 'one-handed', 'quick']);
    expect(TYPING_MODES.every((m) => m.label && m.description)).toBe(true);
    expect(SITE_PRESETS.find((p) => p.name === 'short-max-16')).toEqual({
      name: 'short-max-16',
      label: 'Short max (16)',
      note: '8-16, !@#$%&*',
      rules: { 'min-length': 8, 'max-length': 16, 'min-uppercase': 1, 'min-lowercase': 0, 'min-digits': 1, 'min-symbols': 1, symbols: '!@#$%&*', spaces: false },
    });
    expect(STRENGTH_PRESETS.map((p) => [p.name, p.bits])).toEqual([
      ['minimal', 4],
      ['everyday', 40],
      ['strong', 50],
      ['very-strong', 60],
      ['master-password', 72],
    ]);
    expect(DEFAULT_CONFIG).toEqual({ version: CONFIG_VERSION });
    expect(CONFIG_VERSION).toBe(2);
  });

  it('list every rules, options and sentence key with its default, symbols filled with the default set', () => {
    expect(FIELDS.map((f) => f.section)).toEqual([...Array(8).fill('rules'), ...Array(13).fill('options'), ...Array(7).fill('sentence')]);
    const field = (key: string) => FIELDS.find((f) => f.key === key)!;
    expect(field('rules.symbols')).toMatchObject({ kind: 'symbols', default: defaultRequirements().allowedSymbols, label: 'Allowed symbols' });
    expect(field('rules.max-length')).toMatchObject({ kind: 'int', min: 1, max: 128, default: defaultRequirements().maxLength });
    expect(field('options.strength')).toMatchObject({ kind: 'strength', min: 0, max: 256, default: 'everyday' });
    expect(field('options.strength').choices!.map((c) => c.value)).toEqual(STRENGTH_PRESETS.map((p) => p.name));
    expect(field('options.separator')).toMatchObject({ kind: 'separator', default: 'auto' });
    expect(field('options.separator').choices!.map((c) => c.value)).toEqual(['auto', 'space', 'none']);
    expect(field('sentence.target-length')).toMatchObject({ kind: 'target-length', default: 'none' });
    expect(field('options.comfort').choices!.map((c) => c.value)).toEqual(['strict', 'balanced', 'relaxed']);
  });

  it('are frozen, so a caller cannot change them by accident', () => {
    expect(Object.isFrozen(FIELDS)).toBe(true);
    expect(Object.isFrozen(SITE_PRESETS[0]!.rules)).toBe(true);
    expect(Object.isFrozen(DEFAULT_CONFIG)).toBe(true);
  });
});

describe('resolveConfig', () => {
  it('resolves the configuration that states nothing to the defaults and the ten-finger options', () => {
    const r = settingsFor(DEFAULT_CONFIG);
    expect(r).toMatchObject({ warnings: [], notes: [], changed: [] });
    expect(r.settings).toMatchObject({ req: defaultRequirements(), typingMode: 'ten-finger' });
  });

  it('names the keys of every schema problem at once', () => {
    const r = resolveConfig({ version: 2, rules: { 'max-lenght': 20, 'min-digits': 9 }, 'typing-mode': 'three-finger' });
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.problems.map((p) => p.keys)).toEqual([['rules', 'max-lenght'].join('.')].map((k) => [k]));
    // zod's shape check stops the rest; with the shape right, every value problem comes back.
    const values = resolveConfig({ version: 2, rules: { 'min-digits': 9 }, 'typing-mode': 'three-finger' });
    expect(!values.ok && values.problems.map((p) => p.keys)).toEqual([['typing-mode'], ['rules.min-digits']]);
    expect(!values.ok && values.problems[0]!.message).toContain('Did you mean');
  });

  it('names the keys of a contradiction, and fixes nothing to fit', () => {
    const r = resolveConfig({ version: 2, rules: { 'min-length': 30, 'max-length': 20 } });
    expect(r).toEqual({ ok: false, problems: [{ keys: ['rules.min-length', 'rules.max-length'], message: 'The minimum length (30) is above the maximum (20).' }] });
    const sep = resolveConfig({ version: 2, site: 'no-symbols', options: { separator: ';' } });
    expect(!sep.ok && sep.problems.map((p) => p.keys)).toEqual([['options.separator']]);
  });

  it('resolves rules no sentence is drawn to fit, with a warning on their keys: generate fits the nearest', () => {
    const config = { version: 2, rules: { 'min-length': 4, 'max-length': 6, 'min-uppercase': 0, 'min-digits': 0, 'min-symbols': 0 } };
    const r = settingsFor(config);
    expect(r.warnings).toHaveLength(1);
    expect(r.warnings[0]!.keys).toEqual(['rules.min-length', 'rules.max-length']);
    expect(r.warnings[0]!.message).toMatch(/^No sentence the tool draws fits these rules exactly, so generate draws the nearest one and fits it\. No sentence fits between 4 and 6 characters/);
    const drawn = generate(r.settings);
    expect(drawn.ok && drawn.suggestions[0]!.password.length).toBeLessThanOrEqual(6);
    expect(drawn.ok && drawn.drawnBits).toBeGreaterThan(0); // the nearest draw's own exact count
    expect(drawn.ok && drawn.suggestions[0]!.bits).toBeGreaterThan(0);
    const own = generate(r.settings, { sentence: 'big red fox' });
    expect(own.ok && own.suggestions[0]!.password.length).toBeLessThanOrEqual(6);
  });

  it('warns of a target out of reach and of an option the typing mode has no use for, and still resolves', () => {
    const r = settingsFor({ version: 2, site: 'short-max-16', 'typing-mode': 'two-finger', options: { strength: 'master-password', 'avoid-pinky': true } });
    expect(r.warnings.map((w) => w.keys)).toEqual([['options.strength', 'rules.max-length'], ['options.avoid-pinky']]);
    expect(r.warnings[1]!.message).toBe(
      'options.avoid-pinky sets avoid pinky stretches to on, which Two-finger typing has no use for (two index fingers have no pinky to stretch). It still shapes the passwords as set.',
    );
    // The mode's own value for an option it has no use for is not the user's doing: no warning.
    expect(settingsFor({ version: 2, 'typing-mode': 'two-finger' }).warnings).toEqual([]);
  });

  it('lists the options that differ from the typing mode\'s own as changed', () => {
    expect(settingsFor({ version: 2, 'typing-mode': 'quick', options: 'preset' }).changed).toEqual([]);
    expect(settingsFor({ version: 2, options: { strength: 'everyday', comfort: 'strict', swaps: 3 } }).changed).toEqual(['comfort', 'swaps']);
  });

  it('reads a version 1 configuration, its mode as the typing mode, and says so', () => {
    const r = settingsFor({ version: 1, mode: 'quick' });
    expect(r.settings).toMatchObject({ typingMode: 'quick' });
    expect(r.notes).toHaveLength(1);
  });

  it('gives settings that are plain data, safe to keep and to send between threads', () => {
    const { settings } = settingsFor({ version: 2, site: 'nist-passphrase', swaps: { off: ['o>0'], custom: [{ from: 'tion', to: 'shn' }] } });
    expect(structuredClone(settings)).toEqual(settings);
    expect(JSON.parse(JSON.stringify(settings))).toEqual(settings);
  });
});

describe('generate', () => {
  const { settings } = settingsFor({ version: 2 });

  it('draws a made-up sentence and gives one password with bits, the draw\'s exact bits, readings and rule checks', () => {
    const o = generate(settings);
    expect(o.ok).toBe(true);
    if (!o.ok) return;
    expect(o.suggestions).toHaveLength(1);
    const [s] = o.suggestions;
    expect(s!.hint).toBe(o.sentence!.text);
    expect(s!.bits).toBeGreaterThan(0);
    expect(o.drawnBits).toBeGreaterThan(0);
    expect(s!.checks.every((c) => c.met)).toBe(true);
    expect(Object.keys(s!.readings)).toEqual(['strength', 'raw', 'difficulty', 'memorability']);
    expect(s!.readings.difficulty.text).toContain('(ten-finger)');
  });

  it('keeps a drawn sentence for Refresh, even after a round trip through JSON', () => {
    const first = generate(settings);
    if (!first.ok) throw new Error(first.problem.message);
    const again = generate(settings, { sentence: JSON.parse(JSON.stringify(first.sentence)), count: 3 });
    expect(again.ok && again.suggestions.map((s) => s.hint)).toEqual(Array(again.ok ? again.suggestions.length : 0).fill(first.sentence!.text));
    expect(again.ok && again.sentence!.text).toBe(first.sentence!.text);
    expect(again.ok && again.drawnBits).toBe(first.drawnBits); // the same sentence under the same rules: the same draw
  });

  it('fits a string as the user\'s own sentence: scores and bits, but no drawn bits and no drawn sentence', () => {
    const o = generate(settings, { sentence: 'Sally eats sweets on Sundays', count: 2 });
    expect(o.ok).toBe(true);
    if (!o.ok) return;
    expect(o.sentence).toBeUndefined();
    expect(o.drawnBits).toBeUndefined();
    expect(o.suggestions.length).toBeGreaterThan(0);
    for (const s of o.suggestions) {
      expect(s.hint).toContain('Sally eats sweets on Sundays'); // padding may add to it
      expect(s.bits).toBeGreaterThan(0);
      expect(s.readings.memorability.value).not.toBe('n/a');
    }
  });

  it('scores Difficulty for the configuration\'s typing mode', () => {
    const quick = settingsFor({ version: 2, 'typing-mode': 'quick' }).settings;
    const o = generate(quick);
    expect(o.ok && o.suggestions[0]!.readings.difficulty.text).toContain('(minimal-quick)');
  });

  it('gives a problem, never a throw, for a sentence or a count that cannot be used', () => {
    expect(generate(settings, { sentence: '   ' })).toMatchObject({ ok: false, problem: { keys: [] } });
    expect(generate(settings, { sentence: '!!! ???' })).toMatchObject({ ok: false });
    expect(generate(settings, { count: 0 })).toMatchObject({ ok: false, problem: { message: 'count must be a whole number from 1 to 20; found 0.' } });
    expect(generate(settings, { count: 2.5 })).toMatchObject({ ok: false });
    expect(generate(settings, { sentence: { text: 'not drawn' } as unknown as api.DrawnSentence })).toMatchObject({ ok: false });
  });
});

describe('scorePassword', () => {
  it('reads a password as My list does, from the password and hint alone', () => {
    const password = 'Devoted;sierras;w@rm;2;s4yls';
    const hint = 'devoted sierras warm 2 sails';
    const cold = scoreCold(password, hint);
    expect(scorePassword(password, hint, 'one-handed')).toEqual(
      scoreReadings({ strength: strengthBits(password), raw: rawBits(password), difficulty: difficultyIn(password, cold.difficulty, 'one-handed'), memorability: cold.memorability.score }),
    );
    expect(scorePassword(password, hint).difficulty.text).toContain('(ten-finger)');
  });

  it('has no Memorability without a hint, and refuses a typing mode that does not exist', () => {
    expect(scorePassword('Devoted;sierras;w@rm;2;s4yls', ' ').memorability.value).toBe('n/a');
    expect(() => scorePassword('x', 'y', 'three-finger')).toThrow(RangeError);
    expect(scorePassword('x', 'y', 'minimal-quick').difficulty.text).toContain('(minimal-quick)'); // a label's name is taken too
  });
});

describe('the limits on text, which are those of the front ends\' fields', () => {
  it('scorePassword takes a password up to 128 characters and a hint up to 768, the longest generate returns, and refuses longer with a RangeError before scoring anything', () => {
    expect(() => scorePassword('a'.repeat(129), '')).toThrow(RangeError);
    expect(() => scorePassword('a'.repeat(129), '')).toThrow('The password is 129 characters; 128 is the most this tool scores.');
    expect(() => scorePassword('Correct Horse', 'x'.repeat(769))).toThrow(RangeError);
    expect(() => scorePassword('Correct Horse', 'x'.repeat(769))).toThrow('The hint is 769 characters; 768 is the most this tool takes.');
    expect(scorePassword('a'.repeat(128), 'x'.repeat(768)).strength.label).toBe('Strength');
  });

  it('scorePassword takes back every hint generate returns, one made from a sentence at its 512 and padded to 128 too', () => {
    // One word and punctuation: the sentence stays in the hint whole, and padding adds what it types to it.
    const { settings } = settingsFor({ version: 2, rules: { 'min-length': 128, 'max-length': 128, 'min-digits': 4 } });
    const made = generate(settings, { sentence: `cat${' !'.repeat(254)}`, count: 5 });
    if (!made.ok) throw new Error(made.problem.message);
    for (const s of made.suggestions) {
      expect(s.hint.length).toBeGreaterThan(512);
      expect(scorePassword(s.password, s.hint).strength.label).toBe('Strength');
    }
  });

  it('generate gives a problem for a sentence over 512 characters, readRulesText reads nothing of text over 2,000, configFromYaml gives one problem for text over 64 KB', () => {
    const { settings } = settingsFor({ version: 2 });
    expect(generate(settings, { sentence: 'word '.repeat(103) })).toEqual({ ok: false, problem: { keys: [], message: 'The sentence is 515 characters; 512 is the most this tool takes. Use a shorter sentence.' } });
    expect(readRulesText(`8-20 characters ${'x'.repeat(limits().maxRulesTextLength)}`)).toEqual({ rules: {}, understood: [], unsupported: ['The rules text is 2016 characters; 2000 is the most this tool reads. Copy just the password rules.'] });
    expect(configFromYaml(`version: 2\n#${'x'.repeat(64 * 1024)}\n`)).toEqual({ ok: false, problems: [{ line: 1, message: 'the text is 64 KB, too big to be a configuration (they are a few hundred bytes).' }] });
  });

  it('resolveConfig answers at once for a name far too long to be one', () => {
    const started = performance.now();
    const long = 'x'.repeat(200_000);
    expect(resolveConfig({ version: 2, 'typing-mode': long, site: long, [long]: 1 })).toMatchObject({ ok: false, problems: [{ keys: [long] }] });
    expect(resolveConfig({ version: 2, 'typing-mode': long, site: long, options: { strength: long, separator: long }, sentence: { shrink: long } })).toMatchObject({
      ok: false,
      problems: [{ keys: ['typing-mode'] }, { keys: ['site'] }, { keys: ['sentence.shrink'] }, { keys: ['options.strength'] }, { keys: ['options.separator'] }],
    });
    expect(() => scorePassword('x', 'y', long)).toThrow(RangeError);
    expect(performance.now() - started).toBeLessThan(500);
  });
});

describe('readRulesText', () => {
  it('reads sign-up text as rules values in config keys, ready to merge into rules', () => {
    expect(readRulesText('8-20 characters, at least one number and one of !@#$%')).toEqual({
      rules: { 'min-length': 8, 'max-length': 20, 'min-digits': 1, 'min-symbols': 1, symbols: '!@#$%' },
      understood: ['8-20 characters', 'a digit', 'a symbol from !@#$%'],
      unsupported: [],
    });
  });

  it('takes symbols it rules out from the default set', () => {
    const r = readRulesText('any symbol except ; and ?');
    expect(r.rules.symbols).toBe([...defaultRequirements().allowedSymbols].filter((c) => c !== ';' && c !== '?').join(''));
  });

  it('names a rule it cannot keep, and refuses text past the cap whole', () => {
    expect(readRulesText('exactly 300 characters').unsupported).toHaveLength(1);
    const long = readRulesText(`8-20 characters ${'x'.repeat(limits().maxRulesTextLength)}`);
    expect(long).toMatchObject({ rules: {}, understood: [] });
    expect(long.unsupported).toHaveLength(1);
  });
});

describe('configToYaml and configFromYaml', () => {
  const config: api.Config = {
    version: 2,
    'app-mode': 'sentences',
    'typing-mode': 'two-finger',
    site: 'short-max-16',
    rules: { 'max-length': 14, symbols: '!@#' },
    options: { strength: 'strong', separator: 'none' },
    sentence: { shrink: 'ends', 'target-length': 'none' },
    swaps: { off: ['o>0'], custom: [{ from: 'tion', to: 'shn' }] },
  };

  it('round-trip a configuration', () => {
    const text = configToYaml(config);
    expect(text).toMatch(/^version: 2\n/);
    expect(configFromYaml(text)).toEqual({ ok: true, config });
  });

  it('read a version 1 file as version 2', () => {
    expect(configFromYaml('version: 1\nmode: quick\nrules:\n  max-length: 20\n')).toEqual({ ok: true, config: { version: 2, 'typing-mode': 'quick', rules: { 'max-length': 20 } } });
  });

  it('read a tep.yml with tep\'s own output section: checked as tep checks it, and left out of the configuration', () => {
    expect(configFromYaml('version: 2\ntyping-mode: two-finger\noutput:\n  count: 3\n  sort: strength\n')).toEqual({ ok: true, config: { version: 2, 'typing-mode': 'two-finger' } });
    expect(configFromYaml('version: 2\noutput:\n')).toEqual({ ok: true, config: { version: 2 } });
    expect(configFromYaml('version: 2\noutput:\n  count: 99\n  sort: random\n')).toEqual({
      ok: false,
      problems: [
        { path: 'output.count', line: 3, message: 'output.count must be from 1 to 20; found 99.' },
        { path: 'output.sort', line: 4, message: 'output.sort must be one of memorability, difficulty, strength; found "random".' },
      ],
    });
    expect(configFromYaml('version: 2\noutput:\n  order: strength\n')).toEqual({ ok: false, problems: [{ path: 'output.order', line: 3, message: 'unknown key "order" in output. The keys there are: count, sort.' }] });
    // As plain data a configuration has no output: the section is the file's, not the configuration's.
    expect(resolveConfig({ version: 2, output: { count: 3 } })).toMatchObject({ ok: false, problems: [{ keys: ['output'] }] });
  });

  it('give every problem with its line and key path', () => {
    const r = configFromYaml('version: 2\nrules:\n  max-length: 999\n  min-digits: lots\n');
    expect(r.ok).toBe(false);
    expect(!r.ok && r.problems.map((p) => [p.line, p.path])).toEqual([
      [3, 'rules.max-length'],
      [4, 'rules.min-digits'],
    ]);
  });

  it('give a problem with its line, never a throw, for a pair with no value, a set or an ordered map', () => {
    for (const [text, line] of [['version: 2\n- a\n', 2], ['version: 2\noptions:\n  separator: ?\n', 3], ['? a\n', 1], ['version: 2\nrules: {max-length}\n', 2], ['version: 2\nrules: !!set {a, b}\n', 2], ['version: 2\nswaps:\n  off: [a>@, ? ]\n', 3], ['version: 2\nrules: !!omap [a: 1]\n', 2]] as const) {
      const r = configFromYaml(text);
      expect(!r.ok && r.problems[0], text).toMatchObject({ line, message: expect.stringMatching(/\S/) });
    }
  });

  it('refuse to write a configuration that is not one', () => {
    expect(() => configToYaml({ version: 2, rules: { 'max-length': 999 } })).toThrow(TypeError);
  });
});
