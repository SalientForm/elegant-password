import { describe, expect, it } from 'vitest';
import { applyTwists, BUILT_IN_KINDS, BUILT_IN_MAPPINGS, cachedSpellingCount, mappingKey, SPELLING_BUDGET, spellingsOf, VARIANT_CACHE_LIMIT, twistOutcomes, validateMapping, type Mapping, type TwistOptions } from './twists';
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
    // Spellings are memoised: the same question gives the same objects back.
    expect(spellingsOf('salad', o.mappings, 1)).toBe(spellingsOf('salad', o.mappings, 1));
  });

  it('ignores a swap that replaces nothing, which is at every place in a word and after its end', () => {
    // Item 5: an empty "Replace" was found at every index for ever, the end of the word included.
    const mappings = [{ from: '', to: 'x', kind: 'custom' as const }, m('a', '@')];
    expect(spellingsOf('salad', mappings, 1).map((s) => s.text).sort()).toEqual(['s@lad', 'sal@d', 'salad']);
    expect(applyTwists(['salad'], opts({ mappings }), seeded()).options).toBe(2);
  });
});

describe("the limit on one word's spellings", () => {
  // "a" with two swaps, a>@ and a>4, no two placements making the same text: a run of n has C(n, k) * 2^k spellings of k swaps.
  const mappings = [m('a', '@'), m('a', '4')];
  const run = (n: number) => 'a'.repeat(n);
  const choose = (n: number, k: number) => Array.from({ length: k }, (_, i) => (n - i) / (i + 1)).reduce((a, b) => a * b, 1);
  const free = (count: number) => opts({ count, mappings, minDelta: -Infinity, maxDelta: Infinity });

  it('gives a word every spelling of up to three swaps while writing them out is within SPELLING_BUDGET', () => {
    const all = spellingsOf(run(25), mappings, 3);
    expect(all).toHaveLength(1 + 25 * 2 + choose(25, 2) * 4 + choose(25, 3) * 8); // 19,651
    expect(all.length * 25).toBeLessThanOrEqual(SPELLING_BUDGET);
    expect(twistOutcomes([run(25)], free(3), 3)).toBe(choose(25, 3) * 8);
  });

  it('gives a longer word fewer swaps, and every spelling of that many: never a part of them', () => {
    // One letter more: three swaps would write 22,153 spellings of 26 characters, over the budget, so the word takes two.
    expect((1 + 26 * 2 + choose(26, 2) * 4 + choose(26, 3) * 8) * 26).toBeGreaterThan(SPELLING_BUDGET);
    expect(spellingsOf(run(26), mappings, 3)).toBe(spellingsOf(run(26), mappings, 2));
    expect(spellingsOf(run(26), mappings, 3)).toHaveLength(1 + 26 * 2 + choose(26, 2) * 4);
    // The longest password there is, of nothing but a letter with swaps: one swap, of its 256.
    expect(spellingsOf(run(128), mappings, 3)).toHaveLength(1 + 128 * 2);
    expect(spellingsOf(run(128), BUILT_IN_MAPPINGS, 9)).toHaveLength(1 + 128 * 2);
    // And a word too long for even one keeps its plain spelling.
    expect(spellingsOf(run(600), mappings, 3).map((s) => s.text)).toEqual([run(600)]);
  });

  it('never counts more than there would be with no limit, and counts exactly what a draw chooses from', () => {
    // With no limit, three swaps on the 26 letters are C(26, 3) * 8 = 20,800 results. The word takes two: none of three is counted.
    expect(twistOutcomes([run(26)], free(3), 3)).toBe(0);
    expect(twistOutcomes([run(26)], free(2), 2)).toBe(choose(26, 2) * 4);
    // Beside a short word, the three swaps still land: two on the long word and one on the short, or one and two, or all on the short.
    const words = [run(26), 'banana'];
    const limited = choose(26, 2) * 4 * (3 * 2) + 26 * 2 * (3 * 4) + 8;
    expect(twistOutcomes(words, free(3), 3)).toBe(limited);
    expect(limited).toBeLessThan(limited + choose(26, 3) * 8);
    // The draw is from the same spellings: the same count, and never three swaps on the long word.
    const rng = seeded(3);
    for (let i = 0; i < 200; i++) {
      const r = applyTwists(words, free(3), rng);
      expect(r.options).toBe(limited);
      expect(r.applied.filter((t) => t.wordIndex === 0).length).toBeLessThanOrEqual(2);
    }
    expect(applyTwists([run(26)], free(3), seeded()).options).toBe(choose(26, 2) * 4);
  });

  it('is asked for in bounded work whatever the word: all swap letters, every length to 128, any number of swaps', () => {
    for (let n = 1; n <= 128; n++) {
      for (const word of [run(n), 'sassiest'.repeat(16).slice(0, n), 'tollfreeseattle'.repeat(9).slice(0, n)]) {
        for (const max of [3, 128]) expect(spellingsOf(word, BUILT_IN_MAPPINGS, max).length * n, `${word} ${max}`).toBeLessThanOrEqual(SPELLING_BUDGET);
      }
    }
  }, 30_000);
});

describe('the spelling cache', () => {
  it('keeps at most VARIANT_CACHE_LIMIT spellings, however many words it is asked about: the ones asked about last', () => {
    const mappings = [m('a', '@')];
    // Twelve letters "a" have 299 spellings of up to three swaps: 1,000 such words are more than the cache keeps.
    const word = (i: number) => `${'a'.repeat(12)}${i.toString(36)}`;
    const first = spellingsOf(word(0), mappings, 3);
    expect(first).toHaveLength(299);
    for (let i = 1; i < 1000; i++) {
      spellingsOf(word(i), mappings, 3);
      expect(cachedSpellingCount()).toBeLessThanOrEqual(VARIANT_CACHE_LIMIT);
    }
    expect(cachedSpellingCount()).toBeGreaterThan(VARIANT_CACHE_LIMIT - 299);
    expect(spellingsOf(word(999), mappings, 3)).toBe(spellingsOf(word(999), mappings, 3)); // asked about last: kept
    const again = spellingsOf(word(0), mappings, 3); // asked about first: gone, and made again the same
    expect(again).not.toBe(first);
    expect(again).toEqual(first);
  });

  it('keeps a word that is asked about again while others come and go', () => {
    const mappings = [m('a', '@')];
    const word = (i: number) => `${'a'.repeat(12)}x${i.toString(36)}`;
    const kept = spellingsOf('salad', mappings, 1);
    for (let i = 0; i < 1000; i++) {
      spellingsOf(word(i), mappings, 3);
      expect(spellingsOf('salad', mappings, 1)).toBe(kept);
    }
  });

  it('shares a word between lists that have the same swaps for it, as the lists for two separators do', () => {
    const all = [m('a', '@'), m('l', '!'), m('s', '5')];
    const noFives = all.filter((x) => x.to !== '5'); // the list when "5" is the separator
    expect(spellingsOf('ball', noFives, 2)).toBe(spellingsOf('ball', all, 2)); // no "s" in it: the same spellings
    expect(spellingsOf('salad', noFives, 2)).not.toBe(spellingsOf('salad', all, 2));
    expect(spellingsOf('salad', noFives, 2).map((s) => s.text)).not.toContain('5alad');
    // A list of other objects with the same swaps (the next batch's) finds them too.
    expect(spellingsOf('salad', all.map((x) => ({ ...x })), 2)).toBe(spellingsOf('salad', all, 2));
  });
});
