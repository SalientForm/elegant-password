// The English word lists (languages/en/words.json): every word lowercase
// a-z, 3-8 letters, once on its list; and the loader refuses a list that
// breaks any of that, naming the word's place.

import { describe, expect, it } from 'vitest';
import words from './languages/en/words.json';
import { BASE_PARTS } from './base';
import { CatalogError, loadCatalog } from './load';

const LISTS = ['adjectives', 'nouns', 'verbs', 'adverbs', 'endings', 'prepositions'] as const;

describe.each(LISTS)('the %s', (name) => {
  const list = words[name];

  it('holds only lowercase words of 3-8 letters', () => {
    expect(words.wordLength).toEqual({ min: 3, max: 8 });
    for (const w of list) expect(w).toMatch(/^[a-z]{3,8}$/);
  });

  it('has no duplicates', () => {
    expect(new Set(list).size).toBe(list.length);
  });
});

describe('a word list the loader refuses', () => {
  /** The problems loading the bundled catalogue with these words in place of words.json's. */
  const problems = (changed: Partial<typeof words>) => {
    try {
      loadCatalog({ ...BASE_PARTS, language: { ...BASE_PARTS.language, files: { ...BASE_PARTS.language.files, words: { ...words, ...changed } } } });
    } catch (e) {
      if (e instanceof CatalogError) return e.problems.map((p) => `${p.file} at ${p.path}: ${p.message}`);
      throw e;
    }
    return [];
  };

  it('names a word outside the alphabet, out of the length range, or on its list twice', () => {
    expect(problems({ nouns: ['otters', 'Otters', 'café', 'ox', 'elephants', 'otters'] })).toEqual([
      'languages/en/words.json at nouns[1]: "Otters" is not spelled in the alphabet',
      'languages/en/words.json at nouns[2]: "café" is not spelled in the alphabet',
      'languages/en/words.json at nouns[3]: "ox" is not 3-8 letters long',
      'languages/en/words.json at nouns[4]: "elephants" is not 3-8 letters long',
      'languages/en/words.json at nouns[5]: "otters" is on the list twice',
    ]);
  });

  it('names a length range that runs backwards, and an empty list', () => {
    expect(problems({ wordLength: { min: 9, max: 8 } })[0]).toBe('languages/en/words.json at wordLength: the shortest, 9, is longer than the longest, 8');
    expect(problems({ endings: [] })).toEqual([expect.stringMatching(/^languages\/en\/words\.json at endings: /)]);
  });
});
