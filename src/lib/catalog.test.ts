// The core's accessor: the installed catalogue is the one the core reads, and
// a table derived from it follows it, so a table can never keep the data of
// the catalogue that was installed when its module was imported.

import { afterEach, describe, expect, it, vi } from 'vitest';
import { bundled, BUNDLED_PARTS, catalog, derived, loadCatalog, useCatalog, type Catalog } from './catalog';
import { commonPasswordCount, commonRank } from './common';
import { easedText } from './ease';
import { isListWord, isMadeUpNoun, madeUpNouns, pools } from './grammar';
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
});
