// Exact counting and uniform sampling of word sequences under a length limit.
//
// A template is a list of slots, each with a word pool. We want a word per
// slot, chosen uniformly from all sequences whose total letter count falls in
// [lo, hi]. Counting those sequences gives the true entropy (log2 of the
// count); sampling slot by slot, weighted by how many completions remain,
// gives a uniform pick from exactly that set.

import { randomInt, weightedIndex, type RandomSource } from './random';

/** `f` worked out once per pool (or any object) and kept for as long as the pool lives. */
export function memo<K extends object, V>(f: (key: K) => V): (key: K) => V {
  const cache = new WeakMap<K, V>();
  return (key) => {
    if (!cache.has(key)) cache.set(key, f(key));
    return cache.get(key)!;
  };
}

/** A pool's words grouped by length, in pool order, built once per pool: every model over a pool shares its groups, so a model holds only its counts. */
export const wordsByLength = memo((pool: readonly string[]): ReadonlyMap<number, readonly string[]> => {
  const groups = new Map<number, string[]>();
  for (const w of pool) {
    const bucket = groups.get(w.length);
    if (bucket) bucket.push(w);
    else groups.set(w.length, [w]);
  }
  return groups;
});

export class LengthModel {
  /** byLength[i] maps a word length to the slot-i words of that length, shared with every model over the pool. */
  private readonly byLength: ReadonlyMap<number, readonly string[]>[];
  /** suffix[i][n] = number of ways to fill slots i.. using exactly n letters. */
  private readonly suffix: number[][] = [[1]];

  constructor(pools: readonly (readonly string[])[]) {
    this.byLength = pools.map(wordsByLength);
    for (const groups of [...this.byLength].reverse()) {
      const next = this.suffix[0]!;
      const row: number[] = [];
      for (const [len, words] of groups) {
        next.forEach((ways, rest) => {
          if (ways) row[len + rest] = (row[len + rest] ?? 0) + words.length * ways;
        });
      }
      this.suffix.unshift(Array.from(row, (v) => v ?? 0));
    }
  }

  /** Number of sequences whose letter count is in [lo, hi]. */
  count(lo: number, hi: number): number {
    let total = 0;
    const row = this.suffix[0]!;
    for (let n = Math.max(0, lo); n <= hi && n < row.length; n++) total += row[n]!;
    return total;
  }

  /** Mean letter count over sequences in [lo, hi], or NaN if there are none. */
  meanLength(lo: number, hi: number): number {
    let weighted = 0;
    const row = this.suffix[0]!;
    for (let n = Math.max(0, lo); n <= hi && n < row.length; n++) weighted += row[n]! * n;
    return weighted / this.count(lo, hi);
  }

  /** A uniformly random sequence with letter count in [lo, hi]. */
  sample(lo: number, hi: number, rng: RandomSource): string[] {
    const row = this.suffix[0]!;
    const start = Math.max(0, lo);
    const end = Math.min(hi, row.length - 1);
    if (end < start || this.count(start, end) === 0) throw new RangeError(`No word sequence has a letter count in [${lo}, ${hi}]`);
    let remaining = start + weightedIndex(row.slice(start, end + 1), rng);
    return this.byLength.map((groups, i) => {
      const next = this.suffix[i + 1]!;
      const options = [...groups];
      const [len, bucket] = options[weightedIndex(options.map(([n, ws]) => ws.length * (next[remaining - n] ?? 0)), rng)]!;
      remaining -= len;
      return bucket[randomInt(bucket.length, rng)]!;
    });
  }
}
