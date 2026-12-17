// Padding ("fluff") for fitting: when the sentence, even with every
// word kept whole, is shorter than the site's minimum, fill the gap with
// things that are easy to remember and type. Everything here is planned
// arithmetically so the result lands on the minimum exactly, with no
// recheck and no retry.
//
// Pieces, in the order they are used:
//   word      a short word from the pools, only when more than 3 characters short
//   repeat    a digit or symbol a swap put inside a word, repeated ("$t33l" -> "$t33333l")
//   sequence  a memorable run of digits ("123", "4321"): the language's
//             paddingSequences (language.json), by length
//   marks     a closing mark repeated ("!!")
//   tag       a self-describing length tag, last: "%50" says the whole password is
//             50 characters long (the tag included); "@3" says 3 divides the length
//             of everything to its left. The number is solved, not guessed: for a
//             total tag N = length + 1 + digits(N), so 47 characters get "%50" and
//             48 get "%51", never 53.

import { catalog } from './catalog';
import { wordsByLength } from './lengthModel';
import { randomInt, type RandomSource } from './random';
import { commas, plain } from './messages';

export type LengthTag = 'total' | 'factor' | 'none';

export interface FluffPiece {
  kind: 'word' | 'repeat' | 'sequence' | 'marks' | 'tag';
  text: string;
  /** For 'repeat': which token holds the character, and which character. */
  tokenIndex?: number;
  char?: string;
  /** For 'tag': the number it states. */
  number?: number;
}

export interface FluffPlan {
  pieces: FluffPiece[];
  /** The password length once the pieces are applied. */
  total: number;
}

export interface FluffInputs {
  /** The password's length before padding. */
  length: number;
  min: number;
  max: number;
  /** The separator between tokens; words and sequences are tokens and cost its length too. */
  separator: string;
  tag: LengthTag;
  /** Symbol for the total tag ("%"), if the site allows one. */
  totalSymbol?: string;
  /** Symbol for the factor tag ("@"), if the site allows it. */
  factorSymbol?: string;
  /** The closing mark to repeat ("!"), if the site allows one. */
  mark?: string;
  /** A digit or symbol inside a word that can be repeated. */
  repeatable?: { tokenIndex: number; char: string };
  /** Words to pad with, 3-8 letters. */
  words: readonly string[];
  rng: RandomSource;
}


export const MAX_REPEATS = 3;
/** Words shorter than this are short words, for the padding's choice. */
export const MIN_WORD = 3;
const MAX_WORD = 8;

export const digitsOf = (n: number) => String(n).length;

/** The smallest divisor of n that is at least 2 (n itself when prime). */
export function smallestFactor(n: number): number {
  for (let d = 2; d * d <= n; d++) if (n % d === 0) return d;
  return n;
}

/**
 * The number a total tag states when added to a password of `length`
 * characters: the only N with N = length + 1 + digits(N).
 */
export function totalTagNumber(length: number, min = 0): number {
  // The smallest number that is at least `min`: a 7-character body under a minimum of 10 gets %10, not %9.
  for (let d = 1; d <= 4; d++) {
    const n = length + 1 + d;
    if (digitsOf(n) === d && n >= min) return n;
  }
  throw new RangeError(`No total tag fits a length of ${length}`);
}

const pick = <T,>(items: readonly T[], rng: RandomSource): T => items[randomInt(items.length, rng)]!;

/** Fill exactly `R` characters with words, repeats, sequences and marks, in that order of preference. */
function fill(R: number, short: number, inputs: FluffInputs): { pieces: FluffPiece[]; filled: number } {
  const { separator, words, rng, repeatable, mark } = inputs;
  // The memorable runs of digits: the first holds runs of one digit, the next of two, and so on.
  const sequences = catalog().language.language.paddingSequences;
  const sep = separator.length;
  const byLength = wordsByLength(words);
  const pieces: FluffPiece[] = [];
  let left = R;
  let repeats = 0;
  /** The next piece, and the characters it takes. */
  const next = (): [FluffPiece, number] => {
    // A whole word, only when more than MIN_WORD characters short: the longest that fits (one that uses the whole remainder, or leaves room for something else).
    const longest = Math.min(MAX_WORD, left - sep);
    const wordLen = short > MIN_WORD ? Array.from({ length: Math.max(0, longest - MIN_WORD + 1) }, (_, i) => longest - i).find((n) => byLength.has(n)) : undefined;
    if (wordLen !== undefined) return [{ kind: 'word', text: pick(byLength.get(wordLen)!, rng) }, wordLen + sep];
    if (repeatable && repeats < MAX_REPEATS) {
      const k = Math.min(MAX_REPEATS - repeats, left);
      repeats += k;
      return [{ kind: 'repeat', text: repeatable.char.repeat(k), tokenIndex: repeatable.tokenIndex, char: repeatable.char }, k];
    }
    // A run of digits; a single digit only when there is no mark to use instead.
    const seqLen = Math.min(sequences.length, left - sep);
    if (seqLen >= (mark ? 2 : 1)) return [{ kind: 'sequence', text: pick(sequences[seqLen - 1]!, rng) }, seqLen + sep];
    if (mark) return [{ kind: 'marks', text: mark.repeat(left) }, left];
    // Nothing exact is possible (a one-character gap with a one-character separator and no mark): overshoot by one sequence.
    return [{ kind: 'sequence', text: pick(sequences[0]!, rng) }, 1 + sep];
  };
  while (left > 0) {
    const [piece, takes] = next();
    pieces.push(piece);
    left -= takes;
  }
  return { pieces, filled: R - left };
}

/**
 * Plan the padding that takes a password from `length` to at least `min`
 * (exactly `min` whenever the pieces allow), never above `max`. Returns
 * undefined when nothing fits, or when no padding is needed.
 */
export function planFluff(inputs: FluffInputs): FluffPlan | undefined {
  const { length, min, max, tag, totalSymbol, factorSymbol } = inputs;
  const short = min - length;
  if (short <= 0) return undefined;
  const tagged = (body: { pieces: FluffPiece[] }, symbol: string, n: number, total: number): FluffPlan => ({ pieces: [...body.pieces, { kind: 'tag', text: `${symbol}${n}`, number: n }], total });

  // The tag goes last and states a number about the finished password, so plan it first.
  if (tag === 'total' && totalSymbol) {
    // The tag alone may already cover the gap (nothing to fill); either way it states the true total.
    const body = fill(Math.max(0, short - 1 - digitsOf(min)), short, inputs);
    const n = totalTagNumber(length + body.filled, min);
    if (n <= max) return tagged(body, totalSymbol, n, n);
  }
  if (tag === 'factor' && factorSymbol) {
    // Everything left of the tag must be divisible by the number; try a one-digit then a two-digit number.
    for (const tagLen of [2, 3]) {
      const leftLen = Math.max(length, min - tagLen);
      if (leftLen < 2 || 1 + digitsOf(smallestFactor(leftLen)) !== tagLen) continue;
      const body = fill(leftLen - length, short, inputs);
      const m = smallestFactor(length + body.filled);
      const total = length + body.filled + 1 + digitsOf(m);
      if (total <= max) return tagged(body, factorSymbol, m, total);
    }
  }
  const body = fill(short, short, inputs);
  const total = length + body.filled;
  return total <= max ? { pieces: body.pieces, total } : undefined;
}

/** Apply a repeat piece to a word: the character's first run is extended. */
export function applyRepeat(text: string, char: string, extra: string): string {
  const i = text.indexOf(char);
  return i < 0 ? text + extra : text.slice(0, i + 1) + extra + text.slice(i + 1);
}

const SAID: Record<FluffPiece['kind'], (p: FluffPiece) => string> = {
  word: (p) => plain('core.fluff.word', { text: p.text }),
  repeat: (p) => plain('core.fluff.repeat', { char: p.char!, n: p.text.length }),
  sequence: (p) => plain('core.fluff.sequence', { text: p.text }),
  marks: (p) => plain('core.fluff.marks', { text: p.text }),
  tag: (p) => plain(p.text.startsWith('@') ? 'core.fluff.factor' : 'core.fluff.total', { text: p.text, n: p.number! }),
};

/** Plain-language description of a plan, for the card's steps. */
export const describeFluff = (plan: FluffPlan, min: number): string => plain('core.fluff.padded', { min, pieces: commas(plan.pieces.map((p) => SAID[p.kind](p))) });
