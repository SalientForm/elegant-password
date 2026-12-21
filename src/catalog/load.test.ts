// The catalogue's loader: the bundled catalogue passes its own check and is
// frozen, and a catalogue that fails names the file and the path of each
// problem, so a broken file stops startup with something to fix.

import { describe, expect, it } from 'vitest';
import commonPasswords from './languages/en/common-passwords.json';
import grammar from './languages/en/grammar.json';
import language from './languages/en/language.json';
import ruleText from './languages/en/rule-text.json';
import swaps from './languages/en/swaps.json';
import layout from './layouts/us-qwerty/layout.json';
import typing from './layouts/us-qwerty/typing.json';
import limits from './shared/limits.json';
import presets from './shared/presets.json';
import scoring from './shared/scoring.json';
import cliMessages from './languages/en/messages/cli.json';
import { BASE_PARTS } from './base';
import { bundled, BUNDLED_DOMAINS } from './bundled';
import { complete, COMPLETE_DOMAINS } from './complete';
import { CatalogError, loadCatalog, type CatalogDomains, type CatalogParts } from './load';
import { domainLoaded, domainOf, offersDomain } from './store';
import { DOMAIN_NAMES, type DomainName } from './names';
import { webCatalog } from './web';

/** The base's parts (or others) with one file's contents replaced. */
function withFile(part: keyof CatalogParts, file: string, contents: unknown, parts: CatalogParts = BASE_PARTS): CatalogParts {
  return { ...parts, [part]: { ...parts[part], files: { ...parts[part].files, [file]: contents } } };
}

/** The CatalogError loading these parts throws, with the bundled domains (or others) given as files. */
function failure(parts: CatalogParts, domains: CatalogDomains = BUNDLED_DOMAINS): CatalogError {
  try {
    loadCatalog(parts, domains);
  } catch (e) {
    if (e instanceof CatalogError) return e;
    throw e;
  }
  throw new Error('the catalogue loaded');
}

/** The CatalogError loading the bundled catalogue throws with one domain's file replaced. */
const domainFailure = (name: DomainName, contents: unknown) => failure(BASE_PARTS, { ...BUNDLED_DOMAINS, [name]: contents });

describe('the bundled catalogue', () => {
  it('passes its check: us-qwerty and English', () => {
    const c = bundled();
    expect(c.layout.layout.id).toBe('us-qwerty');
    expect(c.language.language).toMatchObject({ locale: 'en', hooks: 'en', alphabet: 'abcdefghijklmnopqrstuvwxyz' });
    expect(domainOf(c, 'commonPasswords').passwords.slice(0, 3)).toEqual(['password', '123456', '12345678']);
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
    loadCatalog(BASE_PARTS, BUNDLED_DOMAINS);
    expect(Object.isFrozen(BASE_PARTS.language.files.language)).toBe(false);
    expect(Object.isFrozen(BASE_PARTS.language.files.words)).toBe(false);
    expect(Object.isFrozen(BUNDLED_DOMAINS.commonPasswords)).toBe(false);
    expect(Object.isFrozen(domainOf(bundled(), 'commonPasswords'))).toBe(true);
  });
});

describe('each front end\'s catalogue', () => {
  const offered = (c: ReturnType<typeof bundled>) => DOMAIN_NAMES.filter((name) => offersDomain(c, name));
  const loaded = (c: ReturnType<typeof bundled>) => DOMAIN_NAMES.filter((name) => domainLoaded(c, name));

  it('is the base, the same in each, with the domains that front end reads', () => {
    expect(webCatalog().language).toEqual(bundled().language);
    expect(complete().language).toEqual(bundled().language);
    expect(Object.keys(bundled().language.messages)).toEqual(['core']);
  });

  it('for tep and the package, has the common passwords, the rules-text vocabulary, a configuration\'s and tep\'s messages, all loaded: never the web app\'s', () => {
    expect(offered(bundled())).toEqual(['commonPasswords', 'ruleText', 'messages.config', 'messages.cli']);
    expect(loaded(bundled())).toEqual(offered(bundled()));
  });

  it('for the web app, offers every domain, its own messages loaded with the base and the rest loaded when a page needs them', () => {
    expect(offered(webCatalog())).toEqual(DOMAIN_NAMES);
    expect(loaded(webCatalog())).toEqual(['messages.shell', 'messages.web']);
    expect(webCatalog()).toBe(webCatalog());
  });

  it('for the tests, has every domain loaded', () => {
    expect(loaded(complete())).toEqual(DOMAIN_NAMES);
    expect(Object.keys(COMPLETE_DOMAINS).sort()).toEqual([...DOMAIN_NAMES].sort());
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
    expect(failure({ ...BASE_PARTS, shared: { folder: 'shared', files: {} } }).problems).toEqual([
      { file: 'shared/limits.json', path: '', message: 'the file is missing' },
      { file: 'shared/presets.json', path: '', message: 'the file is missing' },
      { file: 'shared/scoring.json', path: '', message: 'the file is missing' },
      { file: 'shared/measures.json', path: '', message: 'the file is missing' },
    ]);
    expect(failure(withFile('shared', 'limts', {})).problems).toEqual([{ file: 'shared/limts.json', path: '', message: 'a file the catalogue does not know' }]);
  });

  it('names a file by its name on disk: commonPasswords is common-passwords.json', () => {
    expect(domainFailure('commonPasswords', undefined).problems).toEqual([{ file: 'languages/en/common-passwords.json', path: '', message: 'the file is missing' }]);
    expect(domainFailure('messages.scoringPage', undefined).problems).toEqual([{ file: 'languages/en/messages/scoring-page.json', path: '', message: 'the file is missing' }]);
  });

  it('names a domain given as a file of the base, and a domain it does not know', () => {
    expect(failure(withFile('language', 'commonPasswords', commonPasswords)).problems).toEqual([
      { file: 'languages/en/common-passwords.json', path: '', message: 'a domain, not a file of the base: give it with the domains' },
    ]);
    expect(failure(withFile('language', 'messages', { core: {}, web: {} })).problems).toEqual([
      { file: 'languages/en/messages/web.json', path: '', message: 'a domain, not a file of the base: give it with the domains' },
    ]);
    expect(failure(BASE_PARTS, { ...BUNDLED_DOMAINS, recipes: {} } as CatalogDomains).problems[0]).toMatchObject({ file: '(recipes)', message: expect.stringMatching(/^a domain the catalogue does not know: the domains are commonPasswords, ruleText, /) });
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
    const e = domainFailure('commonPasswords', { ...commonPasswords, passwords: ['password', '123456', 'password'] });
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
    const e = failure(withFile('layout', 'typing', { ...typing, allSymbols: '!!a€', defaultAllowedSymbols: '!#', rowNames: ['core.keyboard.row.top', 'core.keyboard.row.space'] }));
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

  it('names presets that name one entry twice, leave out an id the code knows, or name what is not there', () => {
    const [minimal, everyday, ...rest] = presets.strengthPresets;
    const [typical, ...sites] = presets.sitePresets;
    const [, ...modes] = presets.typingModes;
    const e = failure(
      withFile('shared', 'presets', {
        ...presets,
        strengthPresets: [minimal, { ...everyday!, bits: 4, aliases: ['minimal'] }, ...rest],
        sitePresets: [{ ...typical!, rules: { minLength: 8 } }, ...sites],
        typingModes: modes,
        modeProfiles: { ...presets.modeProfiles, quick: { ...presets.modeProfiles.quick, values: { ...presets.modeProfiles.quick.values, targetBits: 'tiny' } } },
        choices: { ...presets.choices, separators: presets.choices.separators.map((c) => ({ ...c, value: c.value === '' ? ' ' : c.value })) },
        sortOrders: { ...presets.sortOrders, then: { ...presets.sortOrders.then, strength: ['difficulty', 'difficulty'] } },
      }),
    );
    expect(e.problems.map((p) => `${p.path}: ${p.message}`)).toEqual([
      'strengthPresets[1]: "minimal" names strengthPresets[0] too: an id or alias names one entry',
      'typingModes: "two-finger" is missing: the code knows it, so the list has it',
      'choices.separators: the value " " is not there once: Automatic, a space and none each have one entry',
      'choices.separators: the value "" is not there once: Automatic, a space and none each have one entry',
      'strengthPresets[1].bits: 4 is not above the weaker preset\'s 4: the presets go weakest first',
      'sitePresets[0].rules: the first site preset is the defaults: it states no rules',
      'modeProfiles.quick.values.targetBits: "tiny" is not a strength preset',
      'sortOrders.then.strength: the ties are broken by the other orders, each once: memorability and difficulty',
    ]);
  });

  it('names limits out of order, and defaults or presets past them', () => {
    const e = failure(withFile('shared', 'limits', { ...limits, minCount: 6, shrinkFrom: { min: 9, max: 3 }, targetLength: { min: 1, max: 200 }, maxTargetBits: 64 }));
    expect(e.problems.map((p) => `${p.file} ${p.path}: ${p.message}`)).toEqual([
      'shared/limits.json shrinkFrom.min: 9 is above shrinkFrom.max, 3',
      'shared/limits.json targetLength.max: 200 is above maxLength, 128',
      'shared/presets.json requirementFields.count.default: 5 is not from 6 to 20, as limits.json allows',
      `shared/presets.json defaultSentenceOptions.shrinkFrom: ${presets.defaultSentenceOptions.shrinkFrom} is not from 9 to 3, as limits.json allows`,
      'shared/presets.json strengthPresets[4].bits: 72 is above maxTargetBits, 64',
    ]);
  });

  it('names a rubric whose weights do not add up to 100, cut-points out of order, and bands or weights that disagree', () => {
    const tenFinger = scoring.rubrics['ten-finger'];
    const e = failure(
      withFile('shared', 'scoring', {
        ...scoring,
        criteria: { ...scoring.criteria, rollShare: { ...scoring.criteria.rollShare, cutPoints: [0.05, 0.12, 0.2, 0.3] } },
        rubrics: { ...scoring.rubrics, 'ten-finger': { weights: { ...tenFinger.weights, characters: tenFinger.weights.characters + 1 }, own: { chunks: { measures: 'core.criterion.chunks.measures' } } } },
        bands: { ...scoring.bands, strength: { green: 40, yellow: 40 } },
        memorability: { ...scoring.memorability, brevityWeight: 0.5 },
      }),
    );
    expect(e.problems.map((p) => `${p.path}: ${p.message}`)).toEqual([
      'criteria.rollShare.cutPoints: the cut-points fall from level 1 to 4: a higher value is easier',
      'rubrics.ten-finger.weights: the weights add up to 101, not 100',
      ...(tenFinger.weights.chunks === undefined ? ['rubrics.ten-finger.own.chunks: ten-finger does not weigh chunks'] : []),
      'bands.strength: green, 40, is not above yellow, 40',
      'memorability: fidelityWeight and brevityWeight add up to 1.1, not 1',
    ]);
  });

  it('names preset symbols the layout has no key for', () => {
    const e = failure(withFile('shared', 'presets', { ...presets, requirementFields: { ...presets.requirementFields, allowedSymbols: { ...presets.requirementFields.allowedSymbols, default: '!@€' } } }));
    expect(e.problems).toEqual([{ file: 'shared/presets.json', path: 'requirementFields.allowedSymbols.default', message: '"€" is not one of layouts/us-qwerty\'s symbols' }]);
  });

  it('names a rules-text pattern that does not compile, or names a piece that is not there or names itself', () => {
    const e = domainFailure('ruleText', {
        ...ruleText,
        pieces: { ...ruleText.pieces, loop: '(?:a|{again})', again: '{loop}' },
        kinds: { ...ruleText.kinds, symbol: '\\b(?:symbols?' },
        edge: '\\b{edgeWords}\\b',
        noise: ['[base'],
    });
    expect(e.problems.map((p) => `${p.path}: ${p.message}`)).toEqual([
      'pieces.loop: the piece {loop} names itself (loop -> again -> loop)',
      'pieces.again: the piece {again} names itself (again -> loop -> again)',
      'noise[0]: Invalid regular expression: /[base/: Unterminated character class',
      'kinds.symbol: Invalid regular expression: /\\b(?:symbols?/: Unterminated group',
      `edge: {edgeWords} names no piece: the pieces are ${[...Object.keys(ruleText.pieces), 'loop', 'again'].join(', ')}`,
    ]);
    expect(e.file).toBe('languages/en/rule-text.json');
  });

  it('names a rules-text pattern that captures other groups than the reader takes, and orders of kinds that leave one out or name one twice', () => {
    const [first, ...rest] = ruleText.lengths.patterns;
    const e = domainFailure('ruleText', {
        ...ruleText,
        lengths: { ...ruleText.lengths, patterns: [{ ...first, reads: 'range' }, ...rest] },
        cues: { ...ruleText.cues, required: [...ruleText.cues.required, '(obligatory)'] },
        countTail: '\\b(an?|\\d{1,3})\\b',
        saidOrder: ['letter', 'upper', 'lower', 'digit', 'digit'],
    });
    expect(e.problems.map((p) => `${p.path}: ${p.message}`)).toEqual([
      'lengths.patterns[0].pattern: the pattern captures 1 group; the reader takes 2 from it',
      `cues.required[${ruleText.cues.required.length}]: the pattern captures 1 group; the reader takes 0 from it`,
      'countTail: the pattern captures 1 group; the reader takes 3 from it',
      'saidOrder[4]: "digit" is listed twice',
      'saidOrder: "symbol" is missing: the order has every kind a choice can be among',
    ]);
  });

  it('names rules-text vocabulary the schema does not know: a length reading, a kind of mention, a key', () => {
    const [first, ...rest] = ruleText.lengths.patterns;
    const e = domainFailure('ruleText', { ...ruleText, lengths: { ...ruleText.lengths, patterns: [{ ...first, reads: 'twice' }, ...rest] }, kinds: { ...ruleText.kinds, emoji: 'emoji' }, flags: 'g' });
    expect(e.problems.map((p) => [p.file, p.path])).toEqual([
      ['languages/en/rule-text.json', 'lengths.patterns[0].reads'],
      ['languages/en/rule-text.json', 'kinds'],
      ['languages/en/rule-text.json', ''],
    ]);
    expect(domainFailure('ruleText', { ...ruleText, listJoiners: ['Or '] }).problems[0]).toMatchObject({ path: 'listJoiners[0]' });
  });

  it('names a message that is not written in the message format, a message file it does not know, and a missing one', () => {
    const messages = BASE_PARTS.language.files.messages as { core: Record<string, string> };
    const e = failure(withFile('language', 'messages', { ...messages, core: { ...messages.core, 'test.open': 'Hello {name', 'test.tag': '<em>x' }, recipes: {} }));
    expect(e.problems).toEqual([
      { file: 'languages/en/messages/recipes.json', path: '', message: 'a message file the catalogue does not know' },
    ]);
    expect(failure(withFile('language', 'messages', { ...messages, core: { ...messages.core, 'test.open': 'Hello {name', 'test.tag': '<em>x', 'Bad key': 'x' } })).problems).toEqual([
      { file: 'languages/en/messages/core.json', path: 'Bad key', message: 'a message key: words joined by dots, such as validation.tooLong' },
    ]);
    expect(failure(withFile('language', 'messages', { ...messages, core: { ...messages.core, 'test.open': 'Hello {name', 'test.tag': '<em>x' } })).problems).toEqual([
      { file: 'languages/en/messages/core.json', path: 'test.open', message: 'expected , or } after {name (at character 12)' },
      { file: 'languages/en/messages/core.json', path: 'test.tag', message: '<em> is not closed (at character 1)' },
    ]);
    expect(domainFailure('messages.cli', undefined).problems).toEqual([{ file: 'languages/en/messages/cli.json', path: '', message: 'the file is missing' }]);
    expect(failure(withFile('language', 'messages', {})).problems.map((p) => p.file)).toEqual(['languages/en/messages/core.json']);
  });

  it('checks a domain\'s messages as it checks the base\'s', () => {
    expect(domainFailure('messages.cli', { ...cliMessages, 'test.open': 'Hello {name' }).problems).toEqual([
      { file: 'languages/en/messages/cli.json', path: 'test.open', message: 'expected , or } after {name (at character 12)' },
    ]);
    expect(failure(BASE_PARTS, { ...COMPLETE_DOMAINS, 'messages.web': { 'Bad key': 'x' } }).problems).toEqual([
      { file: 'languages/en/messages/web.json', path: 'Bad key', message: 'a message key: words joined by dots, such as validation.tooLong' },
    ]);
  });

  it('names a message id the data names that is not a message, or a message that takes values the code does not fill in', () => {
    const messages = BASE_PARTS.language.files.messages as { core: Record<string, string> };
    const { 'slot.and': _, ...core } = messages.core;
    const parts = withFile('language', 'messages', { ...messages, core: { ...core, 'level.easy': 'Easy for {who}' } });
    const e = failure({
      ...parts,
      shared: { ...parts.shared, files: { ...parts.shared.files, presets: { ...presets, typingModes: presets.typingModes.map((m, i) => (i ? m : { ...m, label: 'Two-finger' })) } } },
    });
    expect(e.problems).toEqual([
      { file: 'shared/presets.json', path: 'typingModes[0].label', message: 'a message id: its file and key, such as core.field.minLength.label' },
    ]);
    const e2 = failure({
      ...parts,
      shared: { ...parts.shared, files: { ...parts.shared.files, presets: { ...presets, typingModes: presets.typingModes.map((m, i) => (i ? m : { ...m, label: 'core.typingMode.missing' })) } } },
    });
    expect(e2.problems).toEqual([
      { file: 'shared/presets.json', path: 'typingModes[0].label', message: '"core.typingMode.missing" is not a message of languages/en' },
      { file: 'shared/scoring.json', path: 'levels[1]', message: '"core.level.easy" takes {who}, which the code does not fill in here' },
      { file: 'languages/en/grammar.json', path: 'slotLabels.and', message: '"core.slot.and" is not a message of languages/en' },
    ]);
    // The data is the base's, so it names the base's messages only: a page that has not loaded a domain still shows it.
    const e3 = failure(withFile('shared', 'presets', { ...presets, typingModes: presets.typingModes.map((m, i) => (i ? m : { ...m, label: 'shell.page.main' })) }));
    expect(e3.problems).toEqual([
      { file: 'shared/presets.json', path: 'typingModes[0].label', message: '"shell.page.main" is not a message of languages/en/messages/core.json: the data names only the base\'s messages, which every front end loads first' },
    ]);
  });

  it('names a part that is missing', () => {
    const { language: _, ...rest } = BASE_PARTS;
    expect(failure(rest as CatalogParts).problems).toEqual([{ file: '(language)', path: '', message: 'the part is missing: a catalogue has a shared part, a layout and a language' }]);
  });
});
