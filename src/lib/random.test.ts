import { describe, expect, it } from 'vitest';
import { cryptoRandom, randomFloat, randomInt, repeatableRandom, weightedIndex } from './random';
import { seeded } from './testRandom';

describe('randomInt', () => {
  it('stays in range and covers every value', () => {
    const rng = seeded();
    const seen = new Array(7).fill(0);
    for (let i = 0; i < 7000; i++) seen[randomInt(7, rng)]++;
    for (const n of seen) expect(n).toBeGreaterThan(850);
  });

  it('rejects invalid bounds', () => {
    expect(() => randomInt(0)).toThrow(RangeError);
    expect(() => randomInt(1.5)).toThrow(RangeError);
  });

  it('works with the crypto source', () => {
    const n = randomInt(10, cryptoRandom);
    expect(n).toBeGreaterThanOrEqual(0);
    expect(n).toBeLessThan(10);
  });
});

describe('randomFloat', () => {
  it('is in [0, 1)', () => {
    const rng = seeded();
    for (let i = 0; i < 1000; i++) {
      const f = randomFloat(rng);
      expect(f).toBeGreaterThanOrEqual(0);
      expect(f).toBeLessThan(1);
    }
  });
});

describe('weightedIndex', () => {
  it('never picks zero-weight entries and follows the weights', () => {
    const rng = seeded();
    const counts = [0, 0, 0];
    for (let i = 0; i < 9000; i++) counts[weightedIndex([1, 0, 2], rng)]!++;
    expect(counts[1]).toBe(0);
    expect(counts[2]! / counts[0]!).toBeGreaterThan(1.8);
    expect(counts[2]! / counts[0]!).toBeLessThan(2.2);
  });
});

describe('repeatableRandom', () => {
  const first = (text: string, n: number) => {
    const rng = repeatableRandom(text);
    return Array.from({ length: n }, () => rng.uint32());
  };

  it('gives the same numbers for the same text, every time', () => {
    expect(first('1:some inputs', 50)).toEqual(first('1:some inputs', 50));
    // Pinned, so that a machine or a runtime that worked them out another way would show.
    expect(first('1:some inputs', 3)).toEqual([4034274426, 3677675623, 1738405510]);
    for (const n of first('1:some inputs', 50)) {
      expect(Number.isInteger(n)).toBe(true);
      expect(n).toBeGreaterThanOrEqual(0);
      expect(n).toBeLessThan(2 ** 32);
    }
  });

  it('gives other numbers for another text, however small the difference', () => {
    const texts = ['0:some inputs', '1:some inputs', '1:some inputt', '1:some input', '', 'a', 'b', 'aa'];
    const starts = new Set(texts.map((t) => first(t, 4).join(',')));
    expect(starts.size).toBe(texts.length);
  });

  it('spreads its numbers evenly enough for a trial: every value of a small range, about as often', () => {
    const rng = repeatableRandom('a trial');
    const seen = new Array(7).fill(0);
    for (let i = 0; i < 7000; i++) seen[randomInt(7, rng)]++;
    for (const n of seen) expect(n).toBeGreaterThan(850);
    // The first numbers after seeding are spread too: one draw from each of many texts.
    const firsts = new Array(4).fill(0);
    for (let i = 0; i < 4000; i++) firsts[randomInt(4, repeatableRandom(`${i}:inputs`))]++;
    for (const n of firsts) expect(n).toBeGreaterThan(850);
  });
});
