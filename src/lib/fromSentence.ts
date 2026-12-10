// The one engine that makes passwords: turn a sentence, drawn by the tool
// (generate.ts's drawSentence) or typed by the user, into passwords that fit
// the requirements, e.g. "jupiter brings 5 leds for piece" aimed at 12
// characters -> "jr;B;5ls;Fpc". Every option applies to every sentence.
//
// Steps, in order:
//   1. Normalise a typed sentence: lowercase, strip accents and punctuation,
//      split into words. A drawn sentence is already its words.
//   1a. Once per batch, so every card shares the sentence to remember: a
//      leading number goes first when asked for and the sentence has none,
//      and nouns the tool knows become made-up nouns until there are as many
//      as asked for (a drawn sentence already has them). Both show in the hint.
//   2. Initials and shorthand: small words ("for") and N random words become
//      one capital letter ("F", "B"), and N random words of four or more
//      letters are typed as their first and last consonant ("gently" -> "gy"),
//      never taking the letters the uppercase rule needs.
//   3. Shorten: long words are shrunk in the chosen style, either dropping
//      inner vowels ("sweets" -> "swts") or keeping just the first and last
//      consonant ("jupiter" -> "jr"). If still over the target length, keep
//      compressing the longest words: drop vowels, trim interior consonants
//      ("jptr" -> "jpr" -> "jr"), drop small words, turn words into initials,
//      and as a last resort drop words entirely. The least-compressed state
//      that fits and keeps every rule is found by binary search over that
//      ladder; a sentence is refused only when no state keeps every rule.
//   4. Deliberate swaps for typing ease, when on: each word still whole
//      gets its fixed misspelling ("wise" -> "wyse"; see ease.ts). Then
//      fill required digits and symbols with matching twists ("e" -> "3",
//      "a" -> "@"); anything twists cannot supply is appended.
//   5. Apply the user's random twists.
//   6. Capitalise if still needed, join (numbers and small-word initials can
//      glue onto the next word: "5ls", "Fpc"), add closing marks.
//   7. If the sentence is still under the site's minimum even with every
//      word kept whole, pad it: a word when more than 3 short, a repeated
//      digit or symbol, a run of digits, closing marks, and a length tag
//      last ("%50": 50 characters in all). Planned exactly; see fluff.ts.
//   7a. Shortest, with no length to compress toward: the most compressed
//      state whose figure still reaches the strength target.
//   8. Score, once per password kept. The search finishes several
//      candidates per attempt and keeps one, and an attempt can repeat an
//      earlier password; neither a discarded candidate nor a duplicate is
//      ever scored, since scoring costs more than all the steps above.
//
// A batch makes at most MAX_ATTEMPTS_PER_SUGGESTION attempts per password
// asked for; a sentence with less variety than that returns fewer, with a
// warning, rather than spending the attempts on repeats.
//
// Strength: every card's figure is scored cold from the password and the
// sentence (score.ts), however the sentence came about, so a fitted drawn
// sentence and a typed one are measured the same way.

import { applyRepeat, describeFluff, planFluff, type FluffPlan, type LengthTag } from './fluff';
import {
  allowedSymbolSet,
  applyUppercase,
  checkRequirements,
  closingChoices,
  MAX_TWISTS,
  noClosingProblem,
  comfortableSymbols,
  countLower,
  countUpper,
  fewerSwapsWarning,
  isSymbol,
  joinTokens,
  drawSeparator,
  RequirementsError,
  separatorBits,
  separatorsFor,
  trimSeparators,
  usableMappings,
  validate,
  type GenerateOptions,
  type Requirements,
  type GeneratedSentence,
  type Suggestion,
  type WordRole,
} from './generate';
import { commonPasswordProblem, commonRank } from './common';
import { isListWord, isMadeUpNoun, MADE_UP_NOUNS, pools, twoLetter, type Slot } from './grammar';
import { easedText } from './ease';
import { cryptoRandom, randomInt, type RandomSource } from './random';
import { scoreCold } from './score';
import { FAR_SHIFT_LETTERS, isFarShift, isPinkyStretch } from './keyboard';
import { rawBits, strengthBits } from './strength';
import { dropVowels, letterCount, normalizeSentence, plural, sentenceLengthProblem, SMALL_WORDS, trimInterior, wordSpans } from './text';
import { applyTwists, BUILT_IN_MAPPINGS, type AppliedTwist, type Mapping } from './twists';
import { MAX_LENGTH } from './validation';

export { dropVowels, normalizeSentence, SMALL_WORDS, trimInterior } from './text';

export type ShrinkStyle = 'none' | 'vowels' | 'ends';

export interface SentenceOptions {
  /** How long words are shrunk: kept, vowels dropped, or first + last consonant. */
  shrink: ShrinkStyle;
  /** Shrink words this long or longer. */
  shrinkFrom: number;
  /** When compressing toward the target, words may be dropped entirely. */
  allowDropping: boolean;
  /** Small words like "for", "the", "of" become one capital letter. */
  smallWordInitials: boolean;
  /** Compress toward this many characters (null = only the site maximum). */
  targetLength: number | null;
  /** Pad a sentence that is under the site's minimum, after every word has been kept whole. */
  padding: boolean;
  /** The self-describing tag that ends the padding: "%50" (total length), "@3" (a factor of the length before it), or none. */
  lengthTag: LengthTag;
}

/** The range of "Shrink words of N+ letters" and of "Compress toward N characters" (up to the longest password the tool makes), for every front end. */
export const SHRINK_FROM_RANGE = { min: 2, max: 20 } as const;
export const TARGET_LENGTH_RANGE = { min: 1, max: MAX_LENGTH } as const;

export const DEFAULT_SENTENCE_OPTIONS: SentenceOptions = {
  shrink: 'vowels',
  shrinkFrom: 6,
  allowDropping: true,
  smallWordInitials: true,
  targetLength: null,
  padding: true,
  lengthTag: 'total',
};

export interface SentenceResult {
  /**
   * The batch's sentence after step 1a (the leading number, made-up nouns
   * swapped in), lowercase but for made-up nouns in capitals: every word a
   * swap can land in is one of these, or what is left of one.
   */
  words: string[];
  /** The separators each password's was drawn from (one when there was no draw); each suggestion names its own. */
  separators: string[];
  suggestions: Suggestion[];
  warnings: string[];
}

/** A word typed whole (and shrinkable), a number, a capital initial, two-letter shorthand, a made-up noun (typed as it is, case and all), or padding. */
type Kind = 'word' | 'number' | 'initial' | 'shorthand' | 'madeUp' | 'fluff';

interface Token {
  text: string;
  original: string;
  kind: Kind;
  small: boolean;
  /** The word's part of speech in a drawn sentence; a typed sentence's words are 'yours'. */
  role: WordRole;
}

/** The usable mappings, and the subsets that supply a digit or a symbol. Built once per call. */
interface MappingSets {
  all: readonly Mapping[];
  digit: readonly Mapping[];
  symbol: readonly Mapping[];
}

/** Everything one call to fromSentence shares between its attempts. */
interface Context {
  /** The sentence's words, after step 1a. */
  base: readonly string[];
  /** Each word's part of speech (a drawn sentence) or 'yours'. */
  roles: readonly WordRole[];
  /** The sentence to remember: as typed or drawn, with step 1a's number and made-up nouns. */
  hint: string;
  /** What step 1a did, said on every card. */
  sentenceSteps: readonly string[];
  /** The user's own sentence (typed or edited), rather than one the tool drew: the messages say "your sentence". */
  own: boolean;
  req: Requirements;
  opts: SentenceOptions;
  /** This attempt's separator, drawn from `separators`. */
  separator: string;
  /** The separators every password's is drawn from. */
  separators: readonly string[];
  /** What the draw adds to every password's bits: log2 of the number of separators. */
  drawBits: number;
  /** The symbols a password's closing mark is drawn from. */
  closingChoices: string[];
  /** The message when closing marks are needed but none can be used. */
  closingProblem: string;
  mappings: MappingSets;
  /** The whole list in force in this session, for counting where swaps could have landed. */
  active: readonly Mapping[];
  rng: RandomSource;
  /** Compression ladders by starting state, shared across attempts. */
  ladderCache: Map<string, Token[][]>;
}

/** The symbols each length tag may start with, in order of preference. */
export const TAG_SYMBOLS: Record<Exclude<LengthTag, 'none'>, readonly string[]> = { total: ['%', '$', '#'], factor: ['@'] };

/**
 * The symbol a length tag starts with under these rules, or undefined when
 * the site allows none of them comfortably: then the padding simply goes
 * without its tag, and the form says so.
 */
export function lengthTagSymbol(tag: LengthTag, comfortable: readonly string[]): string | undefined {
  return tag === 'none' ? undefined : TAG_SYMBOLS[tag].find((s) => comfortable.includes(s));
}

/** Digit and symbol swaps made for a rule stop here; the rest of the rule comes from an appended number or closing marks (every extra swap multiplies the choices to search). */
export const MAX_RULE_TWISTS = 3;

const toInitial = (t: Token): Token => ({ ...t, text: t.original[0]!.toUpperCase(), kind: 'initial' });
const isNumber = (w: string) => /^[0-9]+$/.test(w);

const digitCount = (words: readonly string[]) => words.join('').replace(/[^0-9]/g, '').length;
const symbolCount = (words: readonly string[]) => [...words.join('')].filter(isSymbol).length;
const describeTwist = (t: AppliedTwist) => `${t.mapping.from} → ${t.mapping.to || '–'} in “${t.before}”`;
/** Letters the uppercase rule can count on: a made-up noun is never recased, so only its capitals count. */
const tokenLetters = (ts: readonly Token[]) => ts.reduce((n, t) => n + (t.kind === 'madeUp' ? countUpper(t.text) : letterCount(t.text)), 0);

/**
 * Deliberate swaps for typing ease on the words still whole: a shortened
 * word is already changed, and an initial, number or padding is not a word
 * to swap. Skipped altogether if the swaps would leave too few letters for
 * the uppercase rule ("bricks" -> "brix" drops two).
 */
function easeWhole(state: readonly Token[], req: Requirements): readonly Token[] {
  if (!req.easeSwaps) return state;
  const eased = state.map((t) => (t.kind === 'word' && t.text === t.original ? { ...t, text: easedText(t.original) } : t));
  return tokenLetters(eased) >= req.minUppercase ? eased : state;
}

/**
 * Make `count` of the words capital initials, drawn uniformly among the sets
 * that keep at least `minLetters` letters. A set is drawn at random and
 * redrawn while it leaves too few letters (no enumeration, so a pasted
 * paragraph costs nothing); after enough misses the words that cost the
 * fewest letters are taken, and if even those leave too few, fewer initials.
 */
function randomInitials(tokens: Token[], count: number, minLetters: number, rng: RandomSource): Token[] {
  const eligible = tokens.flatMap((t, i) => (t.kind === 'word' ? [i] : []));
  const k = Math.min(count, eligible.length);
  if (k === 0) return tokens;
  const letters = tokenLetters(tokens);
  const cost = (i: number) => letterCount(tokens[i]!.text) - 1; // letters lost when a word becomes its initial
  const keeps = (chosen: readonly number[]) => letters - chosen.reduce((n, i) => n + cost(i), 0) >= minLetters;
  const cheapest = [...eligible].sort((a, b) => cost(a) - cost(b)).slice(0, k);
  if (!keeps(cheapest)) return count > 1 ? randomInitials(tokens, count - 1, minLetters, rng) : tokens;
  let chosen = cheapest;
  for (let tries = 0; tries < 64; tries++) {
    const pool = [...eligible];
    const draw: number[] = [];
    for (let j = 0; j < k; j++) draw.push(pool.splice(randomInt(pool.length, rng), 1)[0]!); // a uniform k-subset
    if (keeps(draw)) {
      chosen = draw;
      break;
    }
  }
  return tokens.map((t, i) => (chosen.includes(i) ? toInitial(t) : t));
}

/** Words shorthand can take: whole words of four or more letters that two letters shorten, never small words. */
const shorthandable = (t: Token) => t.kind === 'word' && !t.small && t.original.length >= 4 && twoLetter(t.original) !== t.original;

/**
 * Type `count` random words as two letters, their first and last consonant
 * ("gently" -> "gy"), drawn uniformly among the words that can take it; fewer
 * when the rest would leave too few letters for the uppercase rule. The hint
 * keeps the word.
 */
function randomShorthand(tokens: Token[], count: number, minLetters: number, rng: RandomSource): Token[] {
  const eligible = tokens.flatMap((t, i) => (shorthandable(t) ? [i] : []));
  for (let k = Math.min(count, eligible.length); k > 0; k--) {
    const pool = [...eligible];
    const draw: number[] = [];
    for (let j = 0; j < k; j++) draw.push(pool.splice(randomInt(pool.length, rng), 1)[0]!); // a uniform k-subset
    const out = tokens.map((t, i): Token => (draw.includes(i) ? { ...t, text: twoLetter(t.original), kind: 'shorthand' } : t));
    if (tokenLetters(out) >= minLetters) return out;
  }
  return tokens;
}

/** How many attempts a batch makes per password asked for before it settles for fewer. */
export const MAX_ATTEMPTS_PER_SUGGESTION = 3;

/**
 * A finished candidate before scoring: everything a Suggestion carries that
 * the search and the duplicate check need. Step 8 adds the scores to the
 * drafts that are kept.
 */
interface Draft {
  password: string;
  hint: string;
  words: Suggestion['words'];
  steps: string[];
  twists: AppliedTwist[];
  /** What checkRequirements is told about how the rules were met. */
  endSymbol: string;
  uppercaseHow?: string;
  digitsHow?: string;
  symbolsHow?: string;
}

interface Attempt {
  draft?: Draft;
  problem?: string;
  missedTarget?: boolean;
  /** The least compressed state was already under the minimum length. */
  tooShort?: boolean;
}

/**
 * The compression ladder, one small change at a time, from least to most
 * compressed. Each state is a full token list. Stops when nothing more can
 * be done. Never removes the last letters the uppercase rule needs.
 */
export function* compressions(start: Token[], req: Requirements, opts: SentenceOptions): Generator<Token[]> {
  const minLetters = Math.max(1, req.minUppercase);
  let tokens = start;
  const longestWords = () =>
    tokens
      .map((t, i) => [t, i] as const)
      .filter(([t]) => t.kind === 'word')
      .sort((a, b) => b[0].text.length - a[0].text.length);
  const replace = (i: number, t: Token) => tokens.map((x, j) => (j === i ? t : x));
  const without = (i: number) => tokens.filter((_, j) => j !== i);
  const lettersOk = (ts: Token[]) => tokenLetters(ts) >= minLetters;

  const actions: (() => Token[] | undefined)[] = [
    // Drop vowels from the longest word that can spare them.
    () => {
      for (const [t, i] of longestWords()) {
        const next = replace(i, { ...t, text: dropVowels(t.text) });
        if (dropVowels(t.text) !== t.text && lettersOk(next)) return next;
      }
      return undefined;
    },
    // Trim an interior letter from the longest word, down to two letters.
    () => {
      for (const [t, i] of longestWords()) {
        const next = replace(i, { ...t, text: trimInterior(t.text) });
        if (trimInterior(t.text) !== t.text && lettersOk(next)) return next;
      }
      return undefined;
    },
    // Long numbers keep their leading digits ("2026" -> "20").
    () => {
      const nums = tokens.map((t, i) => [t, i] as const).filter(([t]) => t.kind === 'number' && t.text.length > 1);
      const hit = nums.sort((a, b) => b[0].text.length - a[0].text.length)[0];
      return hit && replace(hit[1], { ...hit[0], text: hit[0].text.slice(0, -1) });
    },
    // Small words carry the least meaning, so they go first.
    () => {
      if (!opts.allowDropping || tokens.length <= 1) return undefined;
      const i = tokens.findIndex((t) => t.small);
      return i >= 0 && lettersOk(without(i)) ? without(i) : undefined;
    },
    // The longest word becomes a capital initial.
    () => {
      for (const [t, i] of longestWords()) {
        const next = replace(i, toInitial(t));
        if (t.text.length > 1 && lettersOk(next)) return next;
      }
      return undefined;
    },
    // Last resort: drop the shortest piece, keeping at least two. Prefer
    // spare numbers (beyond the digits rule) over words with letters.
    () => {
      if (!opts.allowDropping || tokens.length <= 2) return undefined;
      const digits = digitCount(tokens.map((t) => t.text));
      const order = tokens
        .map((t, i) => [t, i] as const)
        .filter(([, i]) => lettersOk(without(i)))
        .sort(
          (a, b) =>
            a[0].text.length - b[0].text.length ||
            Number(b[0].kind === 'number' && digits - b[0].text.length >= req.minDigits) -
              Number(a[0].kind === 'number' && digits - a[0].text.length >= req.minDigits),
        );
      return order[0] && without(order[0][1]);
    },
  ];

  yield tokens;
  for (;;) {
    let next: Token[] | undefined;
    for (const action of actions) {
      next = action();
      if (next) break;
    }
    if (!next) return;
    tokens = next;
    yield tokens;
  }
}

/**
 * A made-up noun: one the tool drew into a noun slot or swapped in. A word
 * the user typed is their own word, even when it is spelled like a key roll
 * ("were", "trio", "port").
 */
const madeUpAt = (word: string, role: WordRole) => role === 'noun' && isMadeUpNoun(word);

function attempt(ctx: Context): Attempt {
  const { base, roles, req, opts, rng } = ctx;
  // 1-2. Tokens, initials and shorthand.
  let start: Token[] = base.map((w, i) => ({
    text: w,
    original: w,
    kind: isNumber(w) ? 'number' : madeUpAt(w, roles[i]!) ? 'madeUp' : 'word',
    small: SMALL_WORDS.has(w),
    role: roles[i]!,
  }));
  if (opts.smallWordInitials) {
    // Small words become initials, but never the letters the uppercase rule needs: the longest stay whole until enough remain.
    const small = start.flatMap((t, i) => (t.kind === 'word' && t.small ? [i] : [])).sort((x, y) => start[y]!.text.length - start[x]!.text.length);
    const minLetters = Math.max(1, req.minUppercase);
    let keep = 0;
    const shaped = () => start.map((t, i) => (small.indexOf(i) >= keep ? toInitial(t) : t));
    while (keep < small.length && tokenLetters(shaped()) < minLetters) keep++;
    start = shaped();
  }
  // Random initials, shorthand and the shrink style are deliberate, but if
  // together they leave the sentence under the minimum length, back off:
  // first keep the longest words whole, then use less shorthand, then fewer
  // initials.
  const shrink = opts.shrink === 'vowels' ? dropVowels : opts.shrink === 'ends' ? twoLetter : undefined;
  // 3. Shrink long words in the chosen style, keeping the `keepWhole` longest ones whole.
  const shrinkableOf = (whole: Token[]) =>
    whole
      .map((t, i) => [t, i] as const)
      .filter(([t]) => shrink && t.kind === 'word' && t.text.length >= opts.shrinkFrom && shrink(t.text) !== t.text)
      .sort((a, b) => b[0].text.length - a[0].text.length)
      .map(([, i]) => i);
  const shaped = (whole: Token[], keepWhole: number) => {
    const shrinkable = shrinkableOf(whole);
    // Shrinking never removes the letters the uppercase rule needs: keep more long words whole until enough remain.
    for (let keep = keepWhole; ; keep++) {
      const out = whole.map((t, i) => (shrinkable.indexOf(i) >= keep && shrink ? { ...t, text: shrink(t.text) } : t));
      if (keep >= shrinkable.length || tokenLetters(out) >= req.minUppercase) return out;
    }
  };
  const minLetters = Math.max(1, req.minUppercase);
  const typedForms = (initials: number, shorthand: number) => randomShorthand(randomInitials(start, initials, minLetters, rng), shorthand, minLetters, rng);
  let result: Attempt = { problem: 'Could not fit this sentence to the requirements.' };
  for (let count = req.initials; count >= 0; count--) {
    for (let short = req.shorthand; short >= 0; short--) {
      const formed = typedForms(count, short);
      const shrinkable = shrinkableOf(formed);
      for (let keepWhole = 0; keepWhole <= shrinkable.length; keepWhole++) {
        result = fitLength(shaped(formed, keepWhole), ctx);
        if (result.draft && keepWhole > 0) result.draft.steps.push('kept some long words whole to reach the minimum length');
        if (result.draft && short < req.shorthand) result.draft.steps.push('typed fewer words as two letters to reach the minimum length');
        if (result.draft && count < req.initials) result.draft.steps.push('used fewer random initials to reach the minimum length');
        if (!result.tooShort) return result;
      }
    }
  }
  // 7. The sentence cannot supply the minimum on its own: keep every word
  // whole, keep the chosen initials and shorthand, and pad the rest.
  if (result.tooShort && opts.padding) {
    result = fitLength(shaped(typedForms(req.initials, req.shorthand), Infinity), ctx, true);
  }
  return result;
}

interface Finished {
  draft: Draft;
  length: number;
}

interface Problem {
  problem: string;
  /** The state was already under the minimum length; more compression cannot help. */
  tooShort?: boolean;
  /** How long the state came out when another rule failed, so the search can still steer by length. */
  length?: number;
  /** The state came out as one of the most common passwords: said over a length problem, which would hide why. */
  common?: boolean;
}

function fitLength(start: Token[], ctx: Context, pad = false): Attempt {
  const { req, opts, separator, ladderCache } = ctx;
  // Compress one step at a time and keep the least-compressed state whose
  // finished password fits. Finishing is exact, so there is no guessing.
  const limit = Math.max(req.minLength, Math.min(req.maxLength, opts.targetLength ?? req.maxLength));
  // Finishing is the costly part, so skip states whose bare joined length is
  // still clearly too long. Finishing can shorten by at most a few
  // characters (digit twists like "for" -> "4"), hence the slack.
  const slack = 2 * (req.minDigits + req.minSymbols) + 4;
  const bare = (ts: readonly Token[]) => easeWhole(ts, req).reduce((n, t) => n + t.text.length, 0) + Math.max(0, ts.length - 1) * separator.length;
  const key = start.map((t) => `${t.kind}:${t.text}`).join(' ');
  let states = ladderCache.get(key);
  if (!states) {
    states = [];
    for (const state of compressions(start, req, opts)) {
      states.push(state);
      if (bare(state) < req.minLength - slack) break; // nothing shorter can be useful
    }
    ladderCache.set(key, states);
  }
  const candidates = states.filter((st) => bare(st) <= limit + slack);
  // If every state is far too long, finish the most compressed one for an exact message.
  if (candidates.length === 0) candidates.push(states.at(-1)!);

  // Binary search for the least-compressed state that fits. Each state is
  // finished at most once (finishing places swaps at random, so the result
  // is kept and reused). Along the ladder a state is either still too long,
  // or short enough: it fits, or it is already under the minimum. The
  // boundary between the two is what we want, and whatever is returned
  // always fits. A state can also break another rule (too few letters to
  // capitalise, or fewer separators than the symbol rule needs with no
  // closing mark allowed); the search steers by its length all the same,
  // and the pick below passes over it to the nearest state that keeps
  // every rule, so a sentence is refused only when no state does.
  const finished = new Map<number, Finished | Problem>();
  const fin = (i: number): Finished | Problem => {
    let f = finished.get(i);
    if (!f) {
      f = finish(candidates[i]!, limit, ctx, pad);
      finished.set(i, f);
    }
    return f;
  };
  const fits = (f: Finished | Problem): f is Finished => !('problem' in f) && f.length <= limit;
  const shortEnough = (f: Finished | Problem) => ('problem' in f ? !!f.tooShort || (f.length !== undefined && f.length <= limit) : f.length <= limit);

  // The first state that is short enough; past the end when even the most compressed is over the target.
  let lo = 0;
  let hi = candidates.length - 1;
  if (!shortEnough(fin(hi))) lo = hi = candidates.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (shortEnough(fin(mid))) hi = mid;
    else lo = mid + 1;
  }

  let best: Finished | undefined;
  let bestAt = -1;
  let short: Problem | undefined;
  let broken: Problem | undefined;
  // The least compressed state that fits: from the boundary on, until the states are under the minimum.
  for (let i = hi; i < candidates.length && !best; i++) {
    const f = fin(i);
    if (fits(f)) {
      best = f;
      bestAt = i;
    }
    else if ('problem' in f && f.tooShort) {
      short = f;
      break;
    } else if ('problem' in f) broken ??= f;
  }
  // Else the most compressed state still over the target that keeps every rule. A less compressed one is longer
  // still, so the first found decides: within the maximum it is kept, over it the sentence needs padding or fewer words.
  for (let i = hi - 1; i >= 0 && !best; i--) {
    const f = fin(i);
    if (!('problem' in f)) {
      if (f.length > req.maxLength && short) return { problem: short.problem, tooShort: true }; // the state under the minimum is the one padding can complete
      best = f;
    } else broken ??= f;
  }
  if (!best) return short && !broken?.common ? { problem: short.problem, tooShort: true } : { problem: broken!.problem };
  if (best.length > req.maxLength) {
    return {
      problem: ctx.own
        ? `Even compressed, your sentence makes ${best.length} characters, over the ${req.maxLength} maximum. Use fewer words or raise the maximum.`
        : `Even compressed, the sentence makes ${best.length} characters, over the ${req.maxLength} maximum. Raise the maximum, or require fewer characters.`,
    };
  }
  // 7a. Shortest, with no length to compress toward (which wins): further down the ladder while the figure still
  // reaches the target. Each state is scored once; the figure falls as the ladder compresses, so the search is binary.
  // Never while padding: the sentence is under the minimum already, and shorter words would only be padded back up.
  if (req.shortest && opts.targetLength === null && bestAt >= 0 && !pad) {
    const bitsAt = new Map<number, number>();
    const reaches = (i: number) => {
      const f = fin(i);
      if (!fits(f)) return false;
      let bits = bitsAt.get(i);
      if (bits === undefined) {
        bits = scoreCold(f.draft.password, f.draft.hint, ctx.active).bits + ctx.drawBits;
        bitsAt.set(i, bits);
      }
      return bits >= req.targetBits;
    };
    if (reaches(bestAt)) {
      let a = bestAt;
      let b = candidates.length - 1;
      while (a < b) {
        const mid = (a + b + 1) >> 1;
        if (reaches(mid)) a = mid;
        else b = mid - 1;
      }
      if (a > bestAt) {
        const f = fin(a) as Finished;
        return { draft: { ...f.draft, steps: [...f.draft.steps, `compressed to ${f.length} characters, the shortest that still reaches the ${req.targetBits}-bit target`] } };
      }
    }
  }
  return { draft: best.draft, missedTarget: opts.targetLength !== null && best.length > limit };
}

/** Steps 4-7 on one compression state: deliberate swaps, required digits and symbols, random twists, case and joining, and padding when asked. Not scored: see `scored`. */
function finish(state: readonly Token[], limit: number, ctx: Context, pad = false): Finished | Problem {
  const { base, req, opts, separator, mappings, rng } = ctx;
  // This password's own closing mark, drawn from the allowed comfortable symbols other than the separator.
  const closing = ctx.closingChoices.length ? ctx.closingChoices[randomInt(ctx.closingChoices.length, rng)] : undefined;
  let { hint } = ctx;
  // Deliberate swaps first, so random swaps land on the words as typed.
  const typed = easeWhole(state, req);
  // Capitalise next: twists only match lowercase letters, so the capitals
  // the uppercase rule needs can never be swapped away.
  // The first word that can take it, like a sentence: the start types fastest (one Shift, then no case change). A
  // made-up noun keeps its case; Shift reach prefers a word one hand can capitalise.
  const capitalised = applyUppercase(typed.map((t) => t.text), req.minUppercase, (i) => typed[i]!.kind === 'madeUp', req.shiftReach);
  let tokens = typed.map((t, i) => ({ ...t, text: capitalised[i]! }));
  const texts = () => tokens.map((t) => t.text);
  const glueOf = (ts: readonly Token[]) =>
    ts.map((t, i) => req.glue && i < ts.length - 1 && ts[i + 1]!.kind !== 'fluff' && (t.kind === 'number' || (t.kind === 'initial' && t.small))); // never onto padding: the padding plan budgeted a separator before each piece
  const setTexts = (words: string[]) => {
    tokens = words.map((text, i) => (tokens[i] ? { ...tokens[i]!, text } : { text, original: text, kind: 'number', small: false, role: 'num' }));
  };
  const twistOpts = {
    skip: (i: number) => tokens[i]?.kind !== 'word',
    minDelta: -1000,
    maxDelta: 1000,
  };
  const steps: string[] = [];

  // 4a. Required digits: half the time digit twists first, then a random number, at the start or the end.
  let digitTwists: AppliedTwist[] = [];
  if (req.minDigits > digitCount(texts())) {
    const need = req.minDigits - digitCount(texts());
    if (randomInt(2, rng) === 0) {
      const r = applyTwists(texts(), { ...twistOpts, count: Math.min(need, MAX_RULE_TWISTS), mappings: mappings.digit }, rng);
      setTexts(r.words);
      digitTwists = r.applied;
    }
    const missing = Math.max(0, req.minDigits - digitCount(texts()));
    if (missing > 0) {
      // A comfortable number of exactly the missing length: close-together digits. It goes in front or at the end,
      // and into the hint at the same place, since it is part of what there is to remember.
      const options = pools(req.comfort, missing).num.filter((x) => x.length === missing);
      const n = options[randomInt(options.length, rng)]!;
      const token: Token = { text: n, original: n, kind: 'number', small: false, role: 'num' };
      const inFront = randomInt(2, rng) === 0;
      tokens = inFront ? [token, ...tokens] : [...tokens, token];
      hint = inFront ? `${n} ${hint}` : `${hint} ${n}`;
      steps.push(`added ${n} ${inFront ? 'in front' : 'at the end'} for the digit rule`);
    }
  }

  // 4b. Required symbols: separators count, then symbol twists, then closing marks.
  const glue = glueOf(tokens);
  const sepSymbols = isSymbol(separator) ? glue.slice(0, -1).filter((g) => !g).length : 0;
  let symbolTwists: AppliedTwist[] = [];
  if (req.minSymbols > sepSymbols + symbolCount(texts())) {
    const need = req.minSymbols - sepSymbols - symbolCount(texts());
    // Some of the rule by swaps, the rest by closing marks: how many swaps is drawn at random, up to the cap.
    const count = randomInt(Math.min(need, MAX_RULE_TWISTS) + 1, rng);
    if (count > 0) {
      const r = applyTwists(texts(), { ...twistOpts, count, mappings: mappings.symbol }, rng);
      setTexts(r.words);
      symbolTwists = r.applied;
    }
  }
  const stillNeeded = Math.max(0, req.minSymbols - sepSymbols - symbolCount(texts()));
  if (stillNeeded > 0 && !closing) return { problem: ctx.closingProblem, length: joinTokens(texts(), glue, separator).length };
  const endSymbol = closing?.repeat(stillNeeded) ?? '';

  // 5. The user's random twists, kept inside the length limits (and the target).
  const current = joinTokens(texts(), glue, separator).length + endSymbol.length;
  const random = applyTwists(
    texts(),
    {
      ...twistOpts,
      count: Math.min(MAX_TWISTS, req.twists + (req.twists > 0 ? randomInt(2, rng) : 0)), // the minimum, or half the time one more, never above the maximum
      mappings: mappings.all,
      minDelta: req.minLength - current,
      maxDelta: Math.max(limit, current) - current,
    },
    rng,
  );
  setTexts(random.words);

  // 6. Case, join, closing marks.
  let ending = endSymbol;
  let password = trimSeparators(joinTokens(texts(), glue, separator) + ending, separator);
  let length = [...password].length;

  // 7. Padding, when the sentence cannot supply the minimum on its own.
  let fluff: FluffPlan | undefined;
  if (length < req.minLength && pad) {
    // Never the separator, which the edge trim would remove from the end and which would blur the tag.
    const comfortable = comfortableSymbols(req).filter((c) => c !== separator);
    const repeatIndex = tokens.findIndex((t) => t.kind === 'word' && /[0-9]/.test(t.text));
    const symbolIndex = repeatIndex < 0 ? tokens.findIndex((t) => t.kind === 'word' && /[^a-zA-Z0-9]/.test(t.text)) : -1;
    const repeatAt = repeatIndex >= 0 ? repeatIndex : symbolIndex;
    const p = pools(req.comfort, 1);
    fluff = planFluff({
      length,
      min: req.minLength,
      max: req.maxLength,
      separator,
      tag: opts.lengthTag,
      totalSymbol: lengthTagSymbol('total', comfortable),
      factorSymbol: lengthTagSymbol('factor', comfortable),
      mark: comfortable.includes('!') ? '!' : closing,
      repeatable: repeatAt >= 0 ? { tokenIndex: repeatAt, char: tokens[repeatAt]!.text.match(/[0-9]/)?.[0] ?? tokens[repeatAt]!.text.match(/[^a-zA-Z0-9]/)![0] } : undefined,
      words: [...p.adj, ...p.noun],
      rng,
    });
    if (fluff) {
      const remembered: string[] = [];
      for (const piece of fluff.pieces) {
        if (piece.kind === 'repeat') {
          const t = tokens[piece.tokenIndex!]!;
          tokens[piece.tokenIndex!] = { ...t, text: applyRepeat(t.text, piece.char!, piece.text) };
        } else if (piece.kind === 'word' || piece.kind === 'sequence') {
          tokens.push({ text: piece.text, original: piece.text, kind: 'fluff', small: false, role: 'fluff' });
          remembered.push(piece.text);
        } else {
          ending += piece.text;
          if (piece.kind === 'tag') remembered.push(piece.text);
        }
      }
      password = trimSeparators(joinTokens(texts(), glueOf(tokens), separator) + ending, separator);
      length = [...password].length;
      if (remembered.length) hint = `${hint} ${remembered.join(' ')}`;
    }
  }
  if (length < req.minLength) {
    return {
      problem: ctx.own
        ? `Your sentence makes ${length} characters, under the ${req.minLength} minimum. Add a few words or lower the minimum.`
        : `The sentence makes ${length} characters, under the ${req.minLength} minimum. Turn padding on or lower the minimum.`,
      tooShort: true,
    };
  }
  if (countUpper(password) < req.minUppercase) {
    return { problem: ctx.own ? `Your sentence does not have ${req.minUppercase} letters to capitalise. Add a word.` : `The sentence does not have ${req.minUppercase} letters to capitalise. Raise the maximum length or use fewer initials and two-letter words.`, length };
  }
  if (countLower(password) < req.minLowercase) {
    return {
      problem: `${ctx.own ? 'Your' : 'The'} sentence does not leave ${plural(req.minLowercase, 'lowercase letter')} beside its ${plural(req.minUppercase, 'capital')}. ${ctx.own ? 'Add a word' : 'Raise the maximum length'}, or require fewer capitals.`,
      length,
    };
  }
  const rank = commonRank(password);
  if (rank !== undefined) {
    return { problem: `${ctx.own ? 'Your' : 'The'} sentence makes "${password}". ${commonPasswordProblem(rank)}. ${ctx.own ? 'Use a longer or less usual sentence' : 'Generate a new sentence'}.`, length, common: true };
  }

  const dropped = base.filter((w) => !state.some((t) => t.original === w));
  if (dropped.length) steps.unshift(`dropped to fit: ${dropped.map((w) => `“${w}”`).join(', ')}`);
  const shortened = state.filter((t) => (t.kind === 'word' || t.kind === 'number') && t.text !== t.original);
  const inits = state.filter((t) => t.kind === 'initial');
  const twoLetters = state.filter((t) => t.kind === 'shorthand');
  const shapeSteps = [
    shortened.length ? `shortened: ${shortened.map((t) => `“${t.original}” → “${t.text}”`).join(', ')}` : '',
    inits.length ? `capital initials: ${inits.map((t) => `“${t.original}” → “${t.text}”`).join(', ')}` : '',
    twoLetters.length ? `typed as two letters, first and last consonant: ${twoLetters.map((t) => `“${t.original}” → “${t.text}”`).join(', ')}` : '',
  ].filter(Boolean);
  steps.unshift(...ctx.sentenceSteps, ...shapeSteps);
  const forced = [...digitTwists, ...symbolTwists];
  if (forced.length) {
    const rules = [digitTwists.length && 'digit', symbolTwists.length && 'symbol'].filter(Boolean).join(' and ');
    steps.push(`for the ${rules} rule: ${forced.map(describeTwist).join(', ')}`);
  }
  if (endSymbol) steps.push(`ended with “${endSymbol}” for the symbol rule`);
  if (fluff) steps.push(describeFluff(fluff, req.minLength));

  return {
    length,
    draft: {
      password,
      hint,
      words: tokens.map((t) => ({ text: t.text, original: t.original, slot: t.role })),
      steps,
      twists: random.applied,
      endSymbol: ending,
      uppercaseHow: inits.length
        ? `capital initials: ${inits.map((t) => t.text).join(' ')}`
        : state.some((t) => t.kind === 'madeUp' && countUpper(t.text) > 0)
          ? `made-up nouns in capitals: ${state.filter((t) => t.kind === 'madeUp' && countUpper(t.text) > 0).map((t) => t.text).join(' ')}`
          : undefined,
      digitsHow: digitTwists.length ? `twisted ${digitTwists.map(describeTwist).join(', ')}` : undefined,
      symbolsHow: symbolTwists.length ? `twisted ${symbolTwists.map(describeTwist).join(', ')}` : undefined,
    },
  };
}

/** Step 8, on a draft that is kept: the cold score over the session's list plus the separator's draw, Strength and Raw from the password alone, and the rule checks. */
function scored(d: Draft, ctx: Context): Suggestion {
  const { password, hint, words, steps, twists, endSymbol, uppercaseHow, digitsHow, symbolsHow } = d;
  const score = scoreCold(password, hint, ctx.active);
  return {
    password,
    hint,
    words,
    steps,
    twists,
    twistBits: score.twistBits,
    twistOptions: score.twistOptions,
    separator: ctx.separator,
    separatorOptions: ctx.separators.length,
    separatorBits: ctx.drawBits,
    // The draw is a fact of the session's rules, not something the text shows: added outside scoreCold, after its cap.
    bits: score.bits + ctx.drawBits,
    strength: strengthBits(password),
    raw: rawBits(password),
    typing: score.typing,
    difficulty: score.difficulty,
    memorability: score.memorability.score,
    checks: checkRequirements(password, ctx.req, { separator: ctx.separator, endSymbol, uppercaseHow, digitsHow, symbolsHow }),
  };
}

/** The sentence as the user typed it, with whitespace tidied: what they should remember. */
const hintOf = (sentence: string) => sentence.trim().replace(/\s+/g, ' ');

/** A typed sentence: the user's own, or a drawn one they edited. */
export function fromSentence(
  sentence: string,
  req: Requirements,
  opts: SentenceOptions = DEFAULT_SENTENCE_OPTIONS,
  options: GenerateOptions = {},
): SentenceResult {
  validate(req);
  // The cap the fields and tep enforce, enforced here too: a sentence restored from storage or passed by any other caller is not left to run for seconds.
  const tooLong = sentenceLengthProblem(sentence);
  if (tooLong) throw new RequirementsError(tooLong);
  const words = normalizeSentence(sentence);
  if (words.length === 0) {
    throw new RequirementsError(
      sentence.trim() ? 'The sentence has no words made of the letters a-z or digits, which are what the keyboard model types; letters with accents are fine.' : 'Type a sentence to turn into a password.',
    );
  }
  const warnings: string[] = [];
  if (words.length < 4) {
    warnings.push('Short sentences are easier to guess. Four or more words, ideally not a famous quote or lyric, is much safer.');
  }
  return fit(words, words.map(() => 'yours'), hintOf(sentence), true, req, opts, options, warnings);
}

/** A sentence the tool drew (generate.ts's drawSentence), as drawn: its words are already the tool's, with their parts of speech. */
export function fitDrawn(
  sentence: GeneratedSentence,
  req: Requirements,
  opts: SentenceOptions = DEFAULT_SENTENCE_OPTIONS,
  options: GenerateOptions = {},
): SentenceResult {
  validate(req);
  return fit(sentence.words, sentence.slots, sentence.words.join(' '), false, req, opts, options, []);
}

/** Put `word` in place of the hint's word number `index`, as the sentence's words are counted (wordSpans), so the hint and the password change the same word. */
function swapInHint(hint: string, index: number, word: string): string {
  const span = wordSpans(hint)[index];
  return span ? hint.slice(0, span[0]) + word + hint.slice(span[1]) : hint;
}

/**
 * Step 1a, once per batch: a leading number, and made-up nouns up to the
 * number asked for. Both change what there is to remember, so every card
 * shares them, and the hint shows them.
 */
function sentenceLevel(words: readonly string[], roles: readonly WordRole[], hint: string, req: Requirements, rng: RandomSource, warnings: string[]) {
  let w = [...words];
  let r = [...roles];
  const steps: string[] = [];
  if (req.includeNumber && !w.some(isNumber)) {
    const options = pools(req.comfort, req.minDigits).num;
    const n = options[randomInt(options.length, rng)]!;
    w = [n, ...w];
    r = ['num', ...r];
    hint = `${n} ${hint}`;
    steps.push(`added ${n} in front: a leading number`);
  }
  const need = req.madeUp - w.filter((x, i) => madeUpAt(x, r[i]!)).length;
  if (need > 0) {
    const nouns = w.flatMap((x, i) => ((r[i] === 'noun' || r[i] === 'yours') && isListWord('noun' satisfies Slot, x) ? [i] : []));
    const chosen: number[] = [];
    while (chosen.length < need && nouns.length) chosen.push(nouns.splice(randomInt(nouns.length, rng), 1)[0]!);
    const made: string[] = [];
    for (const i of chosen.sort((a, b) => a - b)) {
      const noun = MADE_UP_NOUNS[randomInt(MADE_UP_NOUNS.length, rng)]!;
      hint = swapInHint(hint, i, noun);
      made.push(`“${w[i]}” → “${noun}”`);
      w[i] = noun;
      if (r[i] === 'yours') r[i] = 'noun';
    }
    if (made.length) steps.push(`made-up nouns from key rolls: ${made.join(', ')}`);
    if (chosen.length < need) {
      // Counted over the whole sentence: the made-up nouns it already held (a drawn sentence's) and those swapped in now.
      const used = req.madeUp - need + chosen.length;
      const outcome = used > 0 ? `only ${used} of the ${req.madeUp} made-up nouns asked for ${used === 1 ? 'was' : 'were'} used` : req.madeUp === 1 ? 'the made-up noun asked for was not used' : `none of the ${req.madeUp} made-up nouns asked for were used`;
      warnings.push(`This sentence has no ${used > 0 ? 'more ' : ''}nouns on the tool's noun list to replace, so ${outcome}.`);
    }
  }
  return { words: w, roles: r, hint, steps };
}

function fit(
  sentenceWords: readonly string[],
  sentenceRoles: readonly WordRole[],
  sentenceHint: string,
  own: boolean,
  req: Requirements,
  opts: SentenceOptions,
  options: GenerateOptions,
  warnings: string[],
): SentenceResult {
  const { rng = cryptoRandom, mappings = BUILT_IN_MAPPINGS } = options;
  const { words, roles, hint, steps: sentenceSteps } = sentenceLevel(sentenceWords, sentenceRoles, sentenceHint, req, rng, warnings);
  const allowed = allowedSymbolSet(req);
  const separators = separatorsFor(req);
  const drawBits = separatorBits(separators);
  // Every separator Auto draws from is one symbol and takes the same room, so the attempts share one compression cache.
  const ladderCache = new Map<string, Token[][]>();
  // What an attempt needs for each separator it may draw: the closing marks and the swaps never produce it.
  const contexts = new Map(
    separators.map((separator): [string, Context] => {
      const usable = usableMappings(mappings, req, separator);
      return [
        separator,
        {
          base: words,
          roles,
          hint,
          sentenceSteps,
          own,
          req,
          opts,
          separator,
          separators,
          drawBits,
          closingChoices: closingChoices(req, allowed, separator),
          closingProblem: noClosingProblem([...allowed], separator),
          mappings: {
            all: usable,
            digit: usable.filter((m) => /[0-9]/.test(m.to)),
            symbol: usable.filter((m) => [...m.to].some(isSymbol)),
          },
          active: mappings,
          rng,
          ladderCache,
        },
      ];
    }),
  );
  const separator = separators[0]!;

  if (req.twists > 0 && [...contexts.values()].every((c) => c.mappings.all.length === 0)) {
    const because = [req.avoidPinkyStretch ? 'needs a pinky stretch' : '', req.shiftReach ? "needs a Shift key out of one hand's reach" : ''].filter(Boolean);
    warnings.push(`Twists are on, but every enabled mapping uses a symbol this site does not allow${because.length ? ` or that ${because.join(' or ')}` : ''}.`);
  }
  if (req.separator === 'auto' && separator === '' && words.length > 1 && !req.glue) {
    warnings.push('No separator is available, so the words run together. Spaces or a symbol make it easier to read.');
  }
  if (req.shiftReach && req.minUppercase > 0 && !words.some((w, i) => /[a-z]/.test(w) && !madeUpAt(w, roles[i]!) && !isFarShift(w.match(/[a-z]/)![0]!.toUpperCase()))) {
    warnings.push(`No word in this sentence starts with a letter one hand can capitalise while holding Shift (${FAR_SHIFT_LETTERS.join(' ')} are out of reach).`);
  }

  const suggestions: Suggestion[] = [];
  const seen = new Set<string>();
  let problem: string | undefined;
  let missedTarget = false;
  const endings = new Set<string>();
  for (let attempts = 0; suggestions.length < req.count && attempts < req.count * MAX_ATTEMPTS_PER_SUGGESTION; attempts++) {
    // One separator for the whole password, drawn before anything else about it.
    const ctx = contexts.get(drawSeparator(separators, rng))!;
    const a = attempt(ctx);
    if (a.problem) problem = a.problem;
    if (!a.draft || seen.has(a.draft.password)) continue;
    missedTarget ||= !!a.missedTarget;
    seen.add(a.draft.password);
    if (a.draft.endSymbol) endings.add(a.draft.endSymbol[0]!);
    suggestions.push(scored(a.draft, ctx));
  }
  if (suggestions.length === 0) throw new RequirementsError(problem ?? 'Could not fit this sentence to the requirements.');
  // A closing mark is drawn among the comfortable symbols; when none is comfortable, the one used says so.
  for (const end of endings) {
    if (req.avoidPinkyStretch && isPinkyStretch(end)) warnings.push(`Every allowed symbol needs a pinky stretch, so the sentence ends with "${end}".`);
    else if (req.shiftReach && isFarShift(end)) warnings.push(`Every allowed symbol needs a Shift key out of one hand's reach, so the sentence ends with "${end}".`);
  }
  const short = suggestions.filter((s) => s.twists.length < req.twists).length;
  if (short) warnings.push(fewerSwapsWarning(short, req.twists));
  if (missedTarget) {
    warnings.push(`Some versions could not get down to ${opts.targetLength} characters while keeping the required digits and symbols.`);
  }
  if (suggestions.length < req.count) {
    warnings.push(`Only ${plural(suggestions.length, 'different version')} ${suggestions.length === 1 ? 'fits' : 'fit'}; add twists or initials for more variety.`);
  }
  return { words, separators, suggestions, warnings };
}
