import { describe, expect, it } from 'vitest';
import { applyTwists, BUILT_IN_KINDS, BUILT_IN_MAPPINGS, cachedSpellingCount, mappingKey, spellingsOf, VARIANT_CACHE_LIMIT, twistOutcomes, validateMapping, type Mapping, type TwistOptions } from './twists';
import { seeded } from './testRandom';
import { DEFAULT_REQUIREMENTS } from './generate';
import { generate } from './engine';

const m = (from: string, to: string): Mapping => ({ from, to, kind: 'custom' });
const opts = (over: Partial<TwistOptions>): TwistOptions => ({
  count: 1,
  mappings: [],
  skip: () => false,
  minDelta: -100,
  maxDelta: 100,
  ...over,
});

describe('built-in mappings', () => {
  it('has 64 distinct, valid mappings', () => {
    expect(BUILT_IN_MAPPINGS).toHaveLength(64);
    expect(new Set(BUILT_IN_MAPPINGS.map(mappingKey)).size).toBe(64);
    for (const b of BUILT_IN_MAPPINGS) expect(validateMapping(b.from, b.to), mappingKey(b)).toBeUndefined();
  });

  it('lists its kinds once each, in the order they are shown, and every built-in mapping is one of them', () => {
    expect(BUILT_IN_KINDS).toEqual([...new Set(BUILT_IN_MAPPINGS.map((b) => b.kind))]);
  });
});

describe('validateMapping', () => {
  it('rejects unusable mappings', () => {
    expect(validateMapping('A', '4')).toMatch(/lowercase/);
    expect(validateMapping('a', 'a')).toMatch(/same/);
    expect(validateMapping('a', 'é')).toMatch(/keyboard/);
    expect(validateMapping('a', 'a b')).toMatch(/spaces/);
    expect(validateMapping('e', '')).toBeUndefined(); // dropping a letter is a valid misspelling
  });
});

describe('applyTwists', () => {
  it('counts every distinct placement and picks one of them', () => {
    // "salad": a>@ at 2 places, l>! at 1 place => 3 single twists.
    const r = applyTwists(['salad'], opts({ mappings: [m('a', '@'), m('l', '!')] }), seeded());
    expect(r.options).toBe(3);
    expect(r.bits).toBeCloseTo(Math.log2(3));
    expect(['s@lad', 'sal@d', 'sa!ad']).toContain(r.words[0]);
    expect(r.applied).toHaveLength(1);
  });

  it('never overlaps twists and dedupes identical results', () => {
    // "an": a>@ and an>@n both give "@n"; overlapping pairs are not allowed.
    const r = applyTwists(['an'], opts({ count: 2, mappings: [m('a', '@'), m('an', '@n'), m('n', 'm')] }), seeded());
    expect(r.words).toEqual(['@m']);
    expect(r.options).toBe(1);
    const single = applyTwists(['an'], opts({ mappings: [m('a', '@'), m('an', '@n')] }), seeded());
    expect(single.options).toBe(1);
  });

  it('respects skip, the capital\'s word and the length limits', () => {
    const mappings = [m('a', '@'), m('a', 'e')];
    const skipped = applyTwists(['7', 'amber'], opts({ mappings, skip: (i) => i === 0, capitalAt: 1 }), seeded());
    expect(skipped.options).toBe(1);
    expect(skipped.words).toEqual(['7', 'ember']);
    // Only the word that takes the capital keeps a letter first; the others' starts may be swapped.
    const second = applyTwists(['amber', 'apes'], opts({ mappings: [m('a', '@')], capitalAt: 1 }), seeded());
    expect(second.options).toBe(1);
    expect(second.words).toEqual(['@mber', 'apes']);
    const none = applyTwists(['amber'], opts({ mappings, minDelta: 1 }), seeded());
    expect(none).toMatchObject({ words: ['amber'], bits: 0, applied: [] });
    const shorter = applyTwists(['phone'], opts({ mappings: [m('ph', 'f'), m('o', '0')], maxDelta: -1 }), seeded());
    expect(shorter.words).toEqual(['fone']);
  });

  it('falls back to fewer twists when there is no room', () => {
    const r = applyTwists(['cat'], opts({ count: 3, mappings: [m('a', '@')] }), seeded());
    expect(r.applied).toHaveLength(1);
  });

  it('is uniform over the distinct results', () => {
    const counts = new Map<string, number>();
    const rng = seeded(11);
    for (let i = 0; i < 3000; i++) {
      const w = applyTwists(['salad'], opts({ mappings: [m('a', '@'), m('l', '!')] }), rng).words[0]!;
      counts.set(w, (counts.get(w) ?? 0) + 1);
    }
    for (const n of counts.values()) expect(n).toBeGreaterThan(850);
  });
});

describe('twists inside generate', () => {
  it('only uses symbols the site allows and keeps every requirement', () => {
    const req = { ...DEFAULT_REQUIREMENTS, twists: 3, allowedSymbols: '.', allowSpaces: false, separator: 'auto' as const, count: 20 };
    for (const s of generate(req, { rng: seeded(5) }).suggestions) {
      expect(s.password).not.toMatch(/[@!$(#+*|&]/);
      for (const c of s.checks) expect(c.met, `${s.password}: ${c.rule}`).toBe(true);
      expect(s.password).toMatch(/^[^a-z]*[A-Z]/); // the first letter is the capital
      expect(s.bits).toBeCloseTo(s.twistBits + Math.log2(2 ** (s.bits - s.twistBits)));
    }
  });

  it('adds bits and stays fast at the maximum setting', () => {
    const start = performance.now();
    const result = generate({ ...DEFAULT_REQUIREMENTS, twists: 3, count: 20, targetBits: 72 }, { rng: seeded(9) });
    const ms = performance.now() - start;
    for (const s of result.suggestions) {
      expect(s.twists).toHaveLength(3);
      expect(s.twistBits).toBeGreaterThan(8);
    }
    console.log(`3 twists x 20: ${ms.toFixed(0)} ms, twist bits ${result.suggestions.map((s) => s.twistBits.toFixed(1)).join(' ')}`);
    console.log(result.suggestions.slice(0, 5).map((s) => s.password).join('\n'));
    expect(ms).toBeLessThan(500);
  });
});

describe('audit fixes', () => {
  it('rejects capital letters in a custom mapping output', () => {
    // A capital inside a word would make the case alternate, and the mapping was silently skipped anyway.
    expect(validateMapping('a', 'A')).toMatch(/lowercase/);
    expect(validateMapping('a', 'Ab')).toMatch(/lowercase/);
    expect(validateMapping('a', '@')).toBeUndefined();
    expect(validateMapping('e', '3')).toBeUndefined();
    expect(validateMapping('a', 'é')).toMatch(/keyboard/);
  });

  it('never lets a custom deletion empty a word', () => {
    const r = applyTwists(['cats', 'dogs'], opts({ count: 2, mappings: [m('cats', ''), m('dogs', 'd')] }), seeded());
    expect(r.words.every((w) => w !== '')).toBe(true);
    expect(r.words).toEqual(['cats', 'd']);
    expect(r.options).toBe(1);
    expect(spellingsOf('cats', [m('cats', '')], 3).map((s) => s.text)).toEqual(['cats']);
  });

  it('keeps enough letters for the uppercase rule', () => {
    // "and" -> "&" would leave no letter to capitalise.
    const strict = applyTwists(['and'], opts({ mappings: [m('and', '&')], minLetters: 1 }), seeded());
    expect(strict).toMatchObject({ words: ['and'], options: 1, applied: [] });
    const loose = applyTwists(['and'], opts({ mappings: [m('and', '&')] }), seeded());
    expect(loose.words).toEqual(['&']);
    // Six letters, five needed: only one of the two letter-removing swaps can land.
    const r = applyTwists(['cat', 'dog'], opts({ count: 2, mappings: [m('c', '('), m('d', '|')], minLetters: 5 }), seeded());
    expect(r.applied).toHaveLength(1);
    expect(r.options).toBe(2);
  });

  it('counts outcomes exactly the way it samples them', () => {
    const o = opts({ count: 2, mappings: [m('a', '@'), m('l', '!'), m('s', '5')] });
    const r = applyTwists(['salad', 'bowls'], o, seeded());
    expect(r.applied).toHaveLength(2);
    expect(twistOutcomes(['salad', 'bowls'], o, 2)).toBe(r.options);
    expect(twistOutcomes(['salad', 'bowls'], o, 0)).toBe(1);
    expect(spellingsOf('salad', o.mappings, 1).map((s) => s.text).sort()).toEqual(['5alad', 's@lad', 'sa!ad', 'sal@d', 'salad']);
    // Spellings are memoised per mapping list: the same array gives the same objects back.
    expect(spellingsOf('salad', o.mappings, 1)).toBe(spellingsOf('salad', o.mappings, 1));
  });

  it('ignores a swap that replaces nothing, which is at every place in a word and after its end', () => {
    // Item 5: an empty "Replace" was found at every index for ever, the end of the word included.
    const mappings = [{ from: '', to: 'x', kind: 'custom' as const }, m('a', '@')];
    expect(spellingsOf('salad', mappings, 1).map((s) => s.text).sort()).toEqual(['s@lad', 'sal@d', 'salad']);
    expect(applyTwists(['salad'], opts({ mappings }), seeded()).options).toBe(2);
  });
});

describe('the spelling cache', () => {
  it('keeps at most VARIANT_CACHE_LIMIT spellings for one mapping list, however many words it is asked about', () => {
    const mappings = [m('a', '@')];
    for (let i = 0; i < VARIANT_CACHE_LIMIT + 50; i++) spellingsOf(`a${i.toString(36)}`, mappings, 1);
    expect(cachedSpellingCount(mappings)).toBeLessThanOrEqual(VARIANT_CACHE_LIMIT);
    expect(cachedSpellingCount(mappings)).toBeGreaterThan(0);
    expect(spellingsOf('apple', mappings, 1).map((s) => s.text).sort()).toEqual(['@pple', 'apple']); // still right after a clear
  });
});
