// The catalogue's loader: the bundled catalogue passes its own check and is
// frozen, and a catalogue that fails names the file and the path of each
// problem, so a broken file stops startup with something to fix.

import { describe, expect, it } from 'vitest';
import commonPasswords from './languages/en/common-passwords.json';
import grammar from './languages/en/grammar.json';
import language from './languages/en/language.json';
import swaps from './languages/en/swaps.json';
import layout from './layouts/us-qwerty/layout.json';
import typing from './layouts/us-qwerty/typing.json';
import presets from './shared/presets.json';
import { bundled, BUNDLED_PARTS, CatalogError, loadCatalog, type CatalogParts } from './load';

/** The bundled parts with one file's contents replaced. */
function withFile(part: keyof CatalogParts, file: string, contents: unknown): CatalogParts {
  return { ...BUNDLED_PARTS, [part]: { ...BUNDLED_PARTS[part], files: { ...BUNDLED_PARTS[part].files, [file]: contents } } };
}

/** The CatalogError loading these parts throws. */
function failure(parts: CatalogParts): CatalogError {
  try {
    loadCatalog(parts);
  } catch (e) {
    if (e instanceof CatalogError) return e;
    throw e;
  }
  throw new Error('the catalogue loaded');
}

describe('the bundled catalogue', () => {
  it('passes its check: us-qwerty and English', () => {
    const c = bundled();
    expect(c.layout.layout.id).toBe('us-qwerty');
    expect(c.language.language).toMatchObject({ locale: 'en', hooks: 'en', alphabet: 'abcdefghijklmnopqrstuvwxyz' });
    expect(c.language.commonPasswords.passwords.slice(0, 3)).toEqual(['password', '123456', '12345678']);
  });

  it('is built once, and frozen all the way down', () => {
    expect(bundled()).toBe(bundled());
    expect(Object.isFrozen(bundled())).toBe(true);
    expect(Object.isFrozen(bundled().language.language)).toBe(true);
    expect(() => {
      (bundled().language.language as { locale: string }).locale = 'fr';
    }).toThrow(TypeError);
  });

  it('leaves the files it was loaded from as they were', () => {
    loadCatalog(BUNDLED_PARTS);
    expect(Object.isFrozen(BUNDLED_PARTS.language.files.language)).toBe(false);
    expect(Object.isFrozen(BUNDLED_PARTS.language.files.words)).toBe(false);
  });
});

describe('a catalogue that fails its check', () => {
  it('names the file and the path of a wrong value', () => {
    const e = failure(withFile('language', 'language', { ...language, locale: 7 }));
    expect(e.file).toBe('languages/en/language.json');
    expect(e.path).toBe('locale');
    expect(e.message).toMatch(/^The configuration library is not valid: languages\/en\/language\.json at locale: /);
  });

  it('names every problem, in every part', () => {
    const parts = withFile('language', 'language', { ...language, locale: '', hooks: 'Not An Id' });
    const e = failure({ ...parts, layout: { ...parts.layout, files: { ...parts.layout.files, layout: { ...layout, keys: [] } } } });
    expect(e.problems.map((p) => [p.file, p.path])).toEqual([
      ['layouts/us-qwerty/layout.json', ''],
      ['languages/en/language.json', 'locale'],
      ['languages/en/language.json', 'hooks'],
    ]);
    expect(e.problems[0]!.message).toMatch(/keys/); // a key the schema does not know is a mistake, not ignored data
  });

  it('names a file that is missing, and a file it does not know', () => {
    expect(failure({ ...BUNDLED_PARTS, shared: { folder: 'shared', files: {} } }).problems).toEqual([
      { file: 'shared/limits.json', path: '', message: 'the file is missing' },
      { file: 'shared/presets.json', path: '', message: 'the file is missing' },
    ]);
    expect(failure(withFile('shared', 'limts', {})).problems).toEqual([{ file: 'shared/limts.json', path: '', message: 'a file the catalogue does not know' }]);
  });

  it('names a file by its name on disk: commonPasswords is common-passwords.json', () => {
    const { commonPasswords: _, ...files } = BUNDLED_PARTS.language.files;
    expect(failure({ ...BUNDLED_PARTS, language: { ...BUNDLED_PARTS.language, files } }).problems).toEqual([
      { file: 'languages/en/common-passwords.json', path: '', message: 'the file is missing' },
    ]);
  });

  it('names a language whose files disagree with its alphabet, or with themselves', () => {
    const e = failure(
      withFile('language', 'language', {
        ...language,
        vowels: 'aeiouà',
        smallWords: ['a', 'the', 'Of'],
        units: ['one', 'eleventy'],
        paddingSequences: [['1'], ['12', '123']],
      }),
    );
    expect(e.problems.map((p) => `${p.path}: ${p.message}`)).toEqual([
      'vowels: "aeiouà" has a letter outside the alphabet',
      'smallWords[2]: "Of" is not spelled in the alphabet',
      'units[1]: "eleventy" is not one of ruleNumberWords',
      'paddingSequences[1][1]: "123" is not 2 digits long, as its place says',
    ]);
    expect(e.file).toBe('languages/en/language.json');
  });

  it('names a common password listed twice', () => {
    const e = failure(withFile('language', 'commonPasswords', { ...commonPasswords, passwords: ['password', '123456', 'password'] }));
    expect(e.problems).toEqual([{ file: 'languages/en/common-passwords.json', path: 'passwords[2]', message: '"password" is on the list twice' }]);
  });

  it('names a swap set whose rules are not in the notation, or break the rules of their kind', () => {
    const [symbol, digit, spelling, custom, ease] = swaps.sets;
    const e = failure(
      withFile('language', 'swaps', {
        ...swaps,
        sets: [
          { ...symbol, rules: 'a>@ a>@ A>4 s^>$ i>I' },
          { ...digit, id: 'symbol', rules: 'a>@ o>0 é>e' },
          spelling,
          { ...custom, rules: 'x>y' },
          { ...ease, rules: 'i>y c!eiyhk>k s^>5 nope' },
        ],
      }),
    );
    expect(e.problems.map((p) => `${p.path}: ${p.message}`)).toEqual([
      'sets[0].rules: "a>@" is in the set twice',
      'sets[0].rules: "A>4" is not a swap rule: write from>to, from^>to (word end only) or from!letters>to (not before those letters)',
      'sets[0].rules: "s^>$" has a position, which only the swaps for typing ease take',
      'sets[0].rules: "i>I" swaps to a capital, which would make the case alternate inside a word',
      'sets[1].id: "symbol" names two sets',
      'sets[1].rules: "a>@" is in the set "symbol" too, so swaps.off could not tell them apart',
      'sets[1].rules: "é>e" has a letter outside the alphabet',
      "sets[3].rules: the user's own swaps come from their settings, so this set's rules are empty",
      'sets[4].rules: "s^>5" swaps to something other than letters: a swap for typing ease never adds a digit or symbol',
      'sets[4].rules: "nope" is not a swap rule: write from>to, from^>to (word end only) or from!letters>to (not before those letters)',
    ]);
    expect(e.file).toBe('languages/en/swaps.json');
  });

  it('names a language without one set of the user\'s own and one of the swaps for typing ease, and a kind it does not know', () => {
    const [symbol, , , custom] = swaps.sets;
    expect(failure(withFile('language', 'swaps', { ...swaps, sets: [symbol, custom, custom] })).problems.map((p) => `${p.path}: ${p.message}`)).toEqual([
      'sets: a language has one set of kind custom; this one has 2',
      'sets: a language has one set of kind ease; this one has 0',
      'sets[2].id: "custom" names two sets',
    ]);
    expect(failure(withFile('language', 'swaps', { ...swaps, sets: [{ ...symbol, kind: 'leet' }] })).problems[0]).toMatchObject({ file: 'languages/en/swaps.json', path: 'sets[0].kind' });
    expect(failure(withFile('language', 'swaps', { ...swaps, endPreference: ['..'] })).problems[0]).toMatchObject({ path: 'endPreference[0]' });
  });

  it('names a layout whose keys disagree with each other', () => {
    /** What is wrong in layout.json with these changes, as "file path: message" (a key gone from the board may fail typing.json and swaps.json too). */
    const wrong = (changes: Record<string, unknown>) =>
      failure(withFile('layout', 'layout', { ...layout, ...changes }))
        .problems.filter((p) => p.file === 'layouts/us-qwerty/layout.json')
        .map((p) => `${p.file} ${p.path}: ${p.message}`);
    const [numbers, top, home, bottom] = layout.rows;
    const file = 'layouts/us-qwerty/layout.json';
    expect(wrong({ rows: [{ ...numbers!, shifted: '~!@#$%^&*()_' }, top, home, bottom] })).toEqual([
      `${file} rows[0]: the row has 13 base characters and 12 shifted ones: each key types one of each`,
    ]);
    expect(wrong({ rows: [numbers, top, home, { ...bottom!, base: 'zxcvbnm,.a', shifted: 'ZXCVBNM<>A' }] })).toEqual([
      `${file} rows[3].base: "a" is on the board twice (at rows[2].base too)`,
      `${file} rows[3].shifted: "A" is on the board twice (at rows[2].shifted too)`,
      `${file} fingers[7]: "/" is not a base key on the rows`,
    ]);
    expect(wrong({ rows: [numbers, top, home, { ...bottom!, base: 'zxcvbnm,.\t', shifted: 'ZXCVBNM<>?' }] })).toEqual([
      `${file} rows[3].base: a key on the rows types white space: only the space bar does`,
      `${file} fingers[7]: "/" is not a base key on the rows`,
      `${file} fingers: no finger presses "\t"`,
    ]);
    expect(wrong({ fingers: [...layout.fingers.slice(0, 7), `${layout.fingers[7]}xé`] })).toEqual([`${file} fingers[7]: "x" is under two fingers`, `${file} fingers[7]: "é" is not a base key on the rows`]);
    expect(wrong({ homeKeys: { left: 'j', right: 'f' } })).toEqual([`${file} homeKeys.left: "j" is not under the left hand`, `${file} homeKeys.right: "f" is not under the right hand`]);
    expect(wrong({ pinkyHome: { left: 's', right: ':' } })).toEqual([`${file} pinkyHome.left: "s" is not under the left pinky`, `${file} pinkyHome.right: ":" is not a base key on the rows`]);
    expect(wrong({ offModelPress: 'é' })).toEqual([`${file} offModelPress: "é" is not on the board`]);
    expect(wrong({ fingers: layout.fingers.slice(1) })[0]).toMatch(/^layouts\/us-qwerty\/layout\.json fingers: /);
  });

  it('names typing.json\'s symbols that are not the layout\'s, and row names that do not match the rows', () => {
    const e = failure(withFile('layout', 'typing', { ...typing, allSymbols: '!!a€', defaultAllowedSymbols: '!#', rowNames: ['top row', 'space bar'] }));
    expect(e.problems.map((p) => `${p.path}: ${p.message}`)).toEqual([
      'allSymbols: "!" is listed twice',
      'allSymbols: "a" is not a symbol',
      'allSymbols: "€" is not on the board',
      'defaultAllowedSymbols: "#" is not one of allSymbols',
      'rowNames: 2 names for 4 rows and the space bar: one each',
    ]);
    expect(e.file).toBe('layouts/us-qwerty/typing.json');
    expect(failure(withFile('layout', 'typing', { ...typing, cost: { ...typing.cost, roll: -1 } })).problems[0]).toMatchObject({ file: 'layouts/us-qwerty/typing.json', path: 'cost.roll' });
  });

  it('names a swap to a character the layout has no key for', () => {
    const [symbol, ...rest] = swaps.sets;
    const e = failure(withFile('language', 'swaps', { ...swaps, sets: [{ ...symbol!, rules: `${symbol!.rules} e>€` }, ...rest] }));
    expect(e.problems).toEqual([{ file: 'languages/en/swaps.json', path: 'sets[0].rules', message: '"e>€" swaps to "€", which layouts/us-qwerty has no key for' }]);
  });

  it('names a grammar whose parts disagree: a clause twice, a joiner outside the alphabet, a priority on the number or twice, a number range out of order', () => {
    const e = failure(
      withFile('language', 'grammar', {
        ...grammar,
        clauses: [...grammar.clauses, grammar.clauses[0]],
        joiner: 'und!',
        slotPriorities: { ...grammar.slotPriorities, small: ['prep', 'num'], initial: ['prep', 'adv', 'prep'] },
        numberRange: { min: 0, max: 99999 },
      }),
    );
    expect(e.problems.map((p) => `${p.path}: ${p.message}`)).toEqual([
      'clauses[8]: the clause is listed twice',
      'joiner: "und!" is not spelled in the alphabet',
      'slotPriorities.small[1]: the number is no word: it takes no priority',
      'slotPriorities.initial[2]: "prep" is listed twice',
      'numberRange.min: a number starts at 1: it never starts with 0',
      'numberRange.max: 99999 has more than maxDigits (4) digits',
    ]);
    expect(e.file).toBe('languages/en/grammar.json');
    expect(failure(withFile('language', 'grammar', { ...grammar, numberRange: { min: 50, max: 9 } })).problems.map((p) => p.message)).toEqual(['the lowest, 50, is above the highest, 9']);
  });

  it('names a grammar with a slot it does not know, a pool of a word list words.json lacks, or a slot without a label', () => {
    const { and: _, ...labels } = grammar.slotLabels;
    const e = failure(withFile('language', 'grammar', { ...grammar, clauses: [['noun', 'verb', 'num']], pools: { ...grammar.pools, adv: 'adverbials' }, slotLabels: labels }));
    expect(e.problems.map((p) => [p.file, p.path])).toEqual([
      ['languages/en/grammar.json', 'clauses[0][2]'],
      ['languages/en/grammar.json', 'pools.adv'],
      ['languages/en/grammar.json', 'slotLabels.and'],
    ]);
    expect(failure(withFile('language', 'grammar', { ...grammar, maxDigits: 9 })).problems[0]).toMatchObject({ path: 'maxDigits' });
  });

  it('names comfort shares that do not rise from the strictest comfort', () => {
    const e = failure(withFile('shared', 'presets', { ...presets, comfortShares: { strict: 0.7, balanced: 0.7, relaxed: 1 } }));
    expect(e.problems).toEqual([{ file: 'shared/presets.json', path: 'comfortShares.balanced', message: '0.7 is not above the stricter comfort\'s 0.7: each comfort keeps more words than the one before' }]);
    expect(failure(withFile('shared', 'presets', { ...presets, comfortShares: { ...presets.comfortShares, relaxed: 1.5 } })).problems[0]).toMatchObject({ path: 'comfortShares.relaxed' });
  });

  it('names a part that is missing', () => {
    const { language: _, ...rest } = BUNDLED_PARTS;
    expect(failure(rest as CatalogParts).problems).toEqual([{ file: '(language)', path: '', message: 'the part is missing: a catalogue has a shared part, a layout and a language' }]);
  });
});
