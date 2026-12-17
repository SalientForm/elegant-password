// The core's accessor: the installed catalogue is the one the core reads, and
// a table derived from it follows it, so a table can never keep the data of
// the catalogue that was installed when its module was imported.

import { afterEach, describe, expect, it, vi } from 'vitest';
import { bundled, BUNDLED_PARTS, catalog, derived, loadCatalog, useCatalog, type Catalog } from './catalog';
import { commonPasswordCount, commonRank } from './common';
import { easedText } from './ease';
import { isListWord, isMadeUpNoun, keyRolls, madeUpNouns, pools } from './grammar';
import { isFarShift, letterRows, lookupKey, rollRows } from './keyboard';
import { rawBits } from './strength';
import { smallWords } from './text';

const { files } = BUNDLED_PARTS.language;

/** The bundled catalogue with language.json and words.json changed: another language, as far as a derived table can see. */
const modified = (language: Partial<Catalog['language']['language']> = {}, words: Partial<Catalog['language']['words']> = {}) =>
  loadCatalog({
    ...BUNDLED_PARTS,
    language: {
      folder: 'languages/xx',
      files: { ...files, language: { ...(files.language as object), locale: 'en-GB', ...language }, words: { ...(files.words as object), ...words } },
    },
  });

afterEach(() => useCatalog(bundled()));

describe('the installed catalogue', () => {
  it('is the bundled one in the tests, as in the front ends (src/test.setup.ts)', () => {
    expect(catalog()).toBe(bundled());
  });

  it('is the one installed last', () => {
    const other = modified();
    useCatalog(other);
    expect(catalog()).toBe(other);
  });

  it('falls back to the bundled one when none was installed', async () => {
    vi.resetModules();
    const fresh = await import('./catalog');
    expect(fresh.catalog()).toBe(fresh.bundled());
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

    useCatalog(bundled());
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

    useCatalog(bundled());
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
    useCatalog(bundled());
    expect(isMadeUpNoun(word)).toBe(true);
    expect(easedText('wise')).toBe('wyse');
  });

  it('follow another layout: its keys, its rows of letters, its reaches and its typing figures', () => {
    const { layout, typing } = BUNDLED_PARTS.layout.files as { layout: Catalog['layout']['layout']; typing: Catalog['layout']['typing'] };
    const [numbers, top, home, bottom] = layout.rows;
    // q and z change places (both under the left pinky), one hand reaches less far holding Shift, and a digit is one of 16.
    const swapped = loadCatalog({
      ...BUNDLED_PARTS,
      layout: {
        folder: 'layouts/xx',
        files: {
          layout: { ...layout, rows: [numbers, { ...top!, base: 'zwertyuiop[]\\', shifted: 'ZWERTYUIOP{}|' }, home, { ...bottom!, base: 'qxcvbnm,./', shifted: 'QXCVBNM<>?' }], oneHandShiftReach: 3 },
          typing: { ...typing, classSizes: { ...typing.classSizes, digit: 16 } },
        },
      },
    });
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

    useCatalog(bundled());
    expect(lookupKey('q')!.key.y).toBe(1);
    expect(keyRolls()).toContain('qwe');
    expect(rawBits('1234')).toBe(bits);
  });
});
