// Cryptographically secure randomness. Everything that picks a word goes
// through here so the entropy maths stays honest.

export interface RandomSource {
  /** A uniformly random integer in [0, 2^32). */
  uint32(): number;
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
