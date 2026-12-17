// Cryptographically secure randomness. Everything that picks a word goes
// through here so the entropy maths stays honest.

export interface RandomSource {
  /** A uniformly random integer in [0, 2^32). */
  uint32(): number;
  /**
   * Only on a source that walks every outcome instead of drawing one
   * (everyOutcome): which of `count` possible outcomes to take, in place of
   * a draw. randomInt and weightedIndex ask it when it is there.
   */
  choose?(count: number): number;
}

export const cryptoRandom: RandomSource = {
  uint32() {
    const buf = new Uint32Array(1);
    globalThis.crypto.getRandomValues(buf);
    return buf[0]!;
  },
};

/**
 * A source that gives the same numbers for the same text, every time and on
 * every machine: for trying a configuration the same way each time it is
 * tried (fitFixes), so that what is found depends on the configuration
 * alone. Never for a password anyone will use: those are drawn from
 * cryptoRandom, and nothing made from this source is shown or kept.
 */
export function repeatableRandom(text: string): RandomSource {
  // The text hashed into four words of state, each mixing every UTF-16 unit and the word before it (cyrb128), ...
  let h1 = 1779033703;
  let h2 = 3144134277;
  let h3 = 1013904242;
  let h4 = 2773480762;
  for (let i = 0; i < text.length; i++) {
    const unit = text.charCodeAt(i);
    h1 = h2 ^ Math.imul(h1 ^ unit, 597399067);
    h2 = h3 ^ Math.imul(h2 ^ unit, 2869860233);
    h3 = h4 ^ Math.imul(h3 ^ unit, 951274213);
    h4 = h1 ^ Math.imul(h4 ^ unit, 2716044179);
  }
  let a = Math.imul(h3 ^ (h1 >>> 18), 597399067);
  let b = Math.imul(h4 ^ (h2 >>> 22), 2869860233);
  let c = Math.imul(h1 ^ (h3 >>> 17), 951274213);
  let d = Math.imul(h2 ^ (h4 >>> 19), 2716044179);
  // ...and stepped as a small fast counter generator does (sfc32): a 32-bit counter keeps every cycle long.
  return {
    uint32() {
      const sum = (((a + b) | 0) + d) | 0;
      d = (d + 1) | 0;
      a = b ^ (b >>> 9);
      b = (c + (c << 3)) | 0;
      c = ((c << 21) | (c >>> 11)) + sum | 0;
      return sum >>> 0;
    },
  };
}

/** Uniform integer in [0, max), using rejection to avoid modulo bias. */
export function randomInt(max: number, rng: RandomSource = cryptoRandom): number {
  if (!Number.isInteger(max) || max <= 0 || max > 2 ** 32) {
    throw new RangeError(`randomInt: max must be an integer in [1, 2^32], got ${max}`);
  }
  if (rng.choose) return rng.choose(max);
  const limit = 2 ** 32 - (2 ** 32 % max);
  for (;;) {
    const x = rng.uint32();
    if (x < limit) return x % max;
  }
}

/** Uniform float in [0, 1) with 53 bits of precision. */
export function randomFloat(rng: RandomSource = cryptoRandom): number {
  const hi = rng.uint32() >>> 5; // 27 bits
  const lo = rng.uint32() >>> 6; // 26 bits
  return (hi * 2 ** 26 + lo) / 2 ** 53;
}

/** Index chosen with probability proportional to its weight. */
export function weightedIndex(weights: readonly number[], rng: RandomSource = cryptoRandom): number {
  const total = weights.reduce((a, b) => a + b, 0);
  if (!(total > 0)) throw new RangeError('weightedIndex: weights must sum to a positive number');
  if (rng.choose) {
    // Every index that can be drawn, whatever its weight.
    const possible = weights.flatMap((w, i) => (w > 0 ? [i] : []));
    return possible[rng.choose(possible.length)]!;
  }
  let r = randomFloat(rng) * total;
  let last = -1;
  for (let i = 0; i < weights.length; i++) {
    const w = weights[i]!;
    if (w <= 0) continue;
    last = i;
    if (r < w) return i;
    r -= w;
  }
  return last; // float rounding landed past the end
}

/**
 * Every outcome of `run`, which must draw only through the source it is
 * handed (randomInt, weightedIndex): its choices are walked like an
 * odometer, the last one first, so each run takes a path none before it
 * took, and every path is taken once. That is every outcome the run can
 * have with a random source, proved rather than sampled. Undefined when the
 * walk is not finished: there are more than `most.left` paths (which it
 * counts down), `go` said to stop, or the run drew a raw number, which the
 * walk cannot see.
 */
export function everyOutcome<T>(run: (rng: RandomSource) => T, most: { left: number }, go: () => boolean = () => true): T[] | undefined {
  const outcomes: T[] = [];
  let path: number[] = [];
  for (;;) {
    if (most.left <= 0 || !go()) return undefined;
    most.left--;
    const taken: number[] = [];
    const sizes: number[] = [];
    let blind = false;
    const outcome = run({
      uint32() {
        blind = true;
        return cryptoRandom.uint32();
      },
      choose(count) {
        const choice = path[taken.length] ?? 0;
        taken.push(choice);
        sizes.push(count);
        return choice;
      },
    });
    if (blind) return undefined;
    outcomes.push(outcome);
    // The next path: the last choice that has another outcome takes it, and what followed it starts over.
    let last = taken.length - 1;
    while (last >= 0 && taken[last]! + 1 >= sizes[last]!) last--;
    if (last < 0) return outcomes;
    path = [...taken.slice(0, last), taken[last]! + 1];
  }
}
