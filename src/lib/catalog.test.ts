// The core's accessor: the installed catalogue is the one the core reads, and
// a table derived from it follows it, so a table can never keep the data of
// the catalogue that was installed when its module was imported.

import { afterEach, describe, expect, it, vi } from 'vitest';
import { BASE_PARTS } from '../catalog/base';
import { bundled } from '../catalog/bundled';
import { complete, COMPLETE_DOMAINS } from '../catalog/complete';
import { loadCatalog } from '../catalog/load';
import { catalog, derived, useCatalog, type Catalog } from './catalog';
import { commonPasswordCount, commonRank } from './common';
import { fieldNamed } from './config/fields';
import { typingModes } from './difficulty';
import { easedText } from './ease';
import { defaultRequirements } from './generate';
import { comforts, isListWord, isMadeUpNoun, keyRolls, madeUpNouns, pools, shapes, templates } from './grammar';
import { isFarShift, letterRows, lookupKey, rollRows } from './keyboard';
import { rawBits } from './strength';
import { twoLetter } from './language';
import { parseRuleText } from './ruleText';
import { normalizeSentence, smallWords } from './text';
import { fieldLabels } from './validation';

const { files } = BASE_PARTS.language;

/** The bundled catalogue with language.json and words.json changed: another language, as far as a derived table can see. */
const modified = (language: Partial<Catalog['language']['language']> = {}, words: Partial<Catalog['language']['words']> = {}) =>
  loadCatalog({
    ...BASE_PARTS,
    language: {
      folder: 'languages/xx',
      files: { ...files, language: { ...(files.language as object), locale: 'en-GB', ...language }, words: { ...(files.words as object), ...words } },
    },
  }, COMPLETE_DOMAINS);

afterEach(() => useCatalog(complete()));

describe('the installed catalogue', () => {
  it('is the complete one in the tests, every domain installed (src/test.setup.ts)', () => {
    expect(catalog()).toBe(complete());
  });

  it('is the one installed last', () => {
    const other = modified();
    useCatalog(other);
    expect(catalog()).toBe(other);
  });

  it('is none until one is installed: reading it then throws, unless a default was named (the package names the bundled one)', async () => {
    vi.resetModules();
    const fresh = await import('./catalog');
    expect(() => fresh.catalog()).toThrow('No catalogue is installed: a front end installs one at startup (useCatalog), before the core reads it.');
    fresh.setDefaultCatalog(bundled);
    expect(fresh.catalog()).toBe(bundled());
    const other = modified();
    fresh.useCatalog(other);
    expect(fresh.catalog()).toBe(other);
    vi.resetModules();
  });
});

describe('a derived table', () => {
  let builds = 0;
  const locale = () => derived('test.locale', (c) => {
    builds++;
    return c.language.language.locale.toUpperCase();
  });

  it('is built once for each catalogue, follows another catalogue when installed, and comes back with the bundled one', () => {
    builds = 0;
    expect(locale()).toBe('EN');
    expect(locale()).toBe('EN');
    expect(builds).toBe(1);

    useCatalog(modified());
    expect(locale()).toBe('EN-GB');
    expect(builds).toBe(2);

    useCatalog(complete());
    expect(locale()).toBe('EN');
    expect(builds).toBe(2); // the bundled catalogue's table was kept
  });

  it('is kept apart from another key on the same catalogue', () => {
    expect(derived('test.other', () => 'other')).toBe('other');
    expect(locale()).toBe('EN');
  });
});

describe('the core\'s tables from the catalogue', () => {
  it('follow another catalogue: its word lists, small words and common passwords, and come back with the bundled one', () => {
    const nouns = ['otters', 'lakes', 'rivers', 'boats', 'whales', 'ferns', 'stones', 'clouds', 'kites', 'moons', 'hills', 'roads', 'pods'];
    useCatalog(modified({ smallWords: ['the', 'xyz'] }, { nouns }));
    expect(pools('relaxed').noun).toEqual(nouns);
    expect(isListWord('noun', 'pods')).toBe(true);
    expect(isListWord('noun', 'cats')).toBe(false);
    expect(isMadeUpNoun('pods')).toBe(false); // a key roll that is a word on the installed lists
    expect(smallWords().has('xyz')).toBe(true);

    useCatalog(complete());
    expect(pools('relaxed').noun).toBe(catalog().language.words.nouns);
    expect(isListWord('noun', 'cats')).toBe(true);
    expect(smallWords().has('xyz')).toBe(false);
    expect(commonRank('password')).toBe(1);
    expect(commonPasswordCount()).toBe(10_001);
  });

  it('keep a made-up noun and an eased spelling to the installed lists', () => {
    const made = madeUpNouns();
    const word = made.find((w) => /^[a-z]+$/.test(w))!;
    useCatalog(modified({}, { nouns: [word, ...catalog().language.words.nouns] }));
    expect(isMadeUpNoun(word)).toBe(false);
    expect(madeUpNouns()).toHaveLength(made.length - 2); // lowercase and ALL CAPS
    useCatalog(complete());
    expect(isMadeUpNoun(word)).toBe(true);
    expect(easedText('wise')).toBe('wyse');
  });

  it('follow another layout: its keys, its rows of letters, its reaches and its typing figures', () => {
    const { layout, typing } = BASE_PARTS.layout.files as { layout: Catalog['layout']['layout']; typing: Catalog['layout']['typing'] };
    const [numbers, top, home, bottom] = layout.rows;
    // q and z change places (both under the left pinky), one hand reaches less far holding Shift, and a digit is one of 16.
    const swapped = loadCatalog({
      ...BASE_PARTS,
      layout: {
        folder: 'layouts/xx',
        files: {
          layout: { ...layout, rows: [numbers, { ...top!, base: 'zwertyuiop[]\\', shifted: 'ZWERTYUIOP{}|' }, home, { ...bottom!, base: 'qxcvbnm,./', shifted: 'QXCVBNM<>?' }], oneHandShiftReach: 3 },
          typing: { ...typing, classSizes: { ...typing.classSizes, digit: 16 } },
        },
      },
    }, COMPLETE_DOMAINS);
    const bits = rawBits('1234');
    expect(isFarShift('R')).toBe(false);
    useCatalog(swapped);
    expect(lookupKey('q')!.key.y).toBe(3);
    expect(letterRows()).toEqual(['zwertyuiop', 'asdfghjkl', 'qxcvbnm']);
    expect(rollRows()[0]).toBe('zwert');
    expect(keyRolls()).toContain('zwe');
    expect(keyRolls()).not.toContain('qwe');
    expect(isFarShift('R')).toBe(true);
    expect(rawBits('1234')).toBe(4 * Math.log2(16));

    useCatalog(complete());
    expect(lookupKey('q')!.key.y).toBe(1);
    expect(keyRolls()).toContain('qwe');
    expect(rawBits('1234')).toBe(bits);
  });

  it('follow another grammar: its clauses, joiner, number range, shares and vowels, and come back with the bundled one', () => {
    const grammar = files.grammar as Catalog['language']['grammar'];
    const bare = templates().length;
    const drawn = shapes().length;
    const noun = pools('relaxed').noun.length;
    const changed = loadCatalog({
      ...BASE_PARTS,
      shared: { folder: 'shared', files: { ...BASE_PARTS.shared.files, presets: { ...(BASE_PARTS.shared.files.presets as object), comfortShares: { strict: 0.2, balanced: 0.5, relaxed: 1 } } } },
      language: {
        folder: 'languages/xx',
        files: {
          ...files,
          // The shortest clause gone, the joiner "und", numbers 3-9, and "y" a vowel.
          grammar: { ...grammar, clauses: grammar.clauses.slice(1), joiner: 'und', numberRange: { min: 3, max: 9 } },
          language: { ...(files.language as object), vowels: 'aeiouy', alphabet: 'abcdefghijklmnopqrstuvwxyz' },
        },
      },
    }, COMPLETE_DOMAINS);
    useCatalog(changed);
    // Seven clauses alone, then each of the seven joined to every one: 7 + 7 * 7.
    expect(templates()).toHaveLength(7 + 7 * 7);
    expect(templates()[0]!.slots).toEqual(['adj', 'noun', 'verb', 'noun']);
    expect(shapes().every(({ slots }) => String(slots) !== 'noun,verb,noun')).toBe(true);
    expect(pools('relaxed').and).toEqual(['und']);
    expect(pools('relaxed').num).toEqual(['3', '4', '5', '6', '7', '8', '9']);
    expect(pools('strict').noun).toHaveLength(Math.round(noun * 0.2));
    expect(comforts()).toEqual(['strict', 'balanced', 'relaxed']);
    expect(twoLetter('gently')).toBe('gl'); // y is a vowel here
    expect(easedText('wise')).toBe('wyse');

    useCatalog(complete());
    expect(templates()).toHaveLength(bare);
    expect(shapes()).toHaveLength(drawn);
    expect(templates()[0]!.slots).toEqual(['noun', 'verb', 'noun']);
    expect(pools('relaxed').and).toEqual(['and']);
    expect(pools('strict').noun).toHaveLength(Math.round(noun * 0.4));
    expect(twoLetter('gently')).toBe('gy');
  });

  it('split a sentence into words of the installed alphabet', () => {
    expect(normalizeSentence('Die Straße, 3 Mal')).toEqual(['die', 'stra', 'e', '3', 'mal']);
    useCatalog(modified({ alphabet: 'abcdefghijklmnopqrstuvwxyzß' }));
    expect(normalizeSentence('Die Straße, 3 Mal')).toEqual(['die', 'straße', '3', 'mal']);
  });

  it('follow other presets and limits: the defaults, the field table, the labels and the typing modes, and come back with the bundled ones', () => {
    const presets = BASE_PARTS.shared.files.presets as Catalog['shared']['presets'];
    const limits = BASE_PARTS.shared.files.limits as Catalog['shared']['limits'];
    const fields = presets.requirementFields;
    const before = { defaults: defaultRequirements(), labels: fieldLabels(), maxLength: fieldNamed('max-length')!.kind, modes: typingModes().map((m) => m.label) };
    const language = BASE_PARTS.language;
    const messages = language.files.messages as Catalog['language']['messages'];
    useCatalog(
      loadCatalog({
        ...BASE_PARTS,
        language: { ...language, files: { ...language.files, messages: { ...messages, core: { ...messages.core, 'test.glue': 'joined words', 'test.fast': 'Fast' } } } },
        shared: {
          ...BASE_PARTS.shared,
          files: {
            ...BASE_PARTS.shared.files,
            limits: { ...limits, maxLength: 64, targetLength: { min: 1, max: 64 } },
            presets: {
              ...presets,
              requirementFields: { ...fields, maxLength: { ...fields.maxLength, default: 40 }, glue: { ...fields.glue, label: 'core.test.glue' } },
              typingModes: presets.typingModes.map((m) => (m.id === 'quick' ? { ...m, label: 'core.test.fast' } : m)),
            },
          },
        },
      }, COMPLETE_DOMAINS),
    );
    expect(defaultRequirements().maxLength).toBe(40);
    expect(fieldLabels().glue).toBe('joined words');
    expect(fieldNamed('max-length')!.kind).toMatchObject({ type: 'int', max: 64 });
    expect(fieldNamed('glue')!.label).toBe('joined words');
    expect(typingModes().find((m) => m.id === 'quick')!.label).toBe('Fast');

    useCatalog(complete());
    expect(defaultRequirements()).toEqual(before.defaults);
    expect(fieldLabels()).toEqual(before.labels);
    expect(fieldNamed('max-length')!.kind).toEqual(before.maxLength);
    expect(typingModes().map((m) => m.label)).toEqual(before.modes);
  });

  it('read rules text with the installed vocabulary: its cues, abbreviations, list joiners and kinds, and come back with the bundled one', () => {
    const ruleText = COMPLETE_DOMAINS.ruleText;
    const texts = ['Symbols obligatory', 'Required, esp. digits', 'One of ! oder @', 'At least 2 ziffern'];
    const before = texts.map((t) => parseRuleText(t).rules);
    expect(before).toEqual([{}, {}, {}, {}]);
    useCatalog(
      loadCatalog(BASE_PARTS, {
        ...COMPLETE_DOMAINS,
        ruleText: {
          ...ruleText,
          cues: { ...ruleText.cues, required: [...ruleText.cues.required, 'obligatory'] },
          abbreviations: [...ruleText.abbreviations, 'esp'],
          listJoiners: [...ruleText.listJoiners, 'oder'],
          kinds: { ...ruleText.kinds, digit: String(ruleText.kinds.digit).replace('digits?', 'digits?|ziffern') },
        },
      }),
    );
    expect(parseRuleText('Symbols obligatory').rules).toEqual({ minSymbols: 1 });
    expect(parseRuleText('Required, esp. digits').rules).toEqual({ minDigits: 1 }); // the full stop no longer ends the rule
    expect(parseRuleText('One of ! oder @')).toMatchObject({ rules: { minSymbols: 1, allowedSymbols: '!@' }, understood: ['a symbol from !@'] });
    expect(parseRuleText('At least 2 ziffern').rules).toEqual({ minDigits: 2 });

    useCatalog(complete());
    expect(texts.map((t) => parseRuleText(t).rules)).toEqual(before);
  });
});
