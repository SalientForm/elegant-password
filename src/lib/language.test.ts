// The language hooks: what English's algorithms do that its data cannot
// say, picked by the installed language's `hooks` id, with the data they
// read (the vowels) the installed language's.

import { afterEach, describe, expect, it } from 'vitest';
import { BASE_PARTS } from '../catalog/base';
import { bundled } from '../catalog/bundled';
import { complete, COMPLETE_DOMAINS } from '../catalog/complete';
import { loadCatalog } from '../catalog/load';
import { useCatalog } from './catalog';
import { hooks, twoLetter } from './language';

afterEach(() => useCatalog(complete()));

describe("English's hooks", () => {
  it('type a word as two letters: its first letter and its last consonant', () => {
    expect(twoLetter('jupiter')).toBe('jr');
    expect(twoLetter('piece')).toBe('pc');
    expect(twoLetter('gently')).toBe('gy');
  });

  it('keep the last letter of a word with no consonant after its first, and a word of two letters or fewer whole', () => {
    expect(twoLetter('idea')).toBe('id');
    expect(twoLetter('eau')).toBe('eu');
    expect(twoLetter('on')).toBe('on');
  });

  it('are the ones the installed language names, and read its vowels', () => {
    expect(bundled().language.language.hooks).toBe('en');
    expect(hooks().twoLetter('jupiter')).toBe('jr');
    const { files } = BASE_PARTS.language;
    useCatalog(loadCatalog({ ...BASE_PARTS, language: { folder: 'languages/xx', files: { ...files, language: { ...(files.language as object), vowels: 'aeiouy' } } } }, COMPLETE_DOMAINS));
    expect(twoLetter('gently')).toBe('gl');
  });
});
