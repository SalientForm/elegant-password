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
// warning, rather than spending the attempts on repeats. Its fitting is
// also bounded by work (FIT_BUDGET), which only a long sentence under rules
// no state of it meets comes near.
//
// Strength: every card's figure is scored cold from the password and the
// sentence (score.ts), however the sentence came about, so a fitted drawn
// sentence and a typed one are measured the same way.

import { Capped, memo } from './cache';
import { commonPasswordProblem, commonRank } from './common';
import { easedText } from './ease';
import { applyRepeat, describeFluff, planFluff, type FluffPlan, type LengthTag } from './fluff';
import {
  allowedSymbolSet,
  applyUppercase,
  checkRequirements,
  closingChoices,
  COMFORT_RULES,
  comfortableSymbols,
  countDigits,
  countLower,
  countSymbols,
  countUpper,
  drawSeparator,
  fewerSwapsWarning,
  isSymbol,
  joinTokens,
  MAX_LENGTH,
  MAX_TWISTS,
  noClosingProblem,
  RequirementsError,
  separatorBits,
  separatorsFor,
  trimSeparators,
  uncomfortable,
  usableMappings,
  validate,
  type CheckContext,
  type FitWork,
  type GenerateOptions,
  type GeneratedSentence,
  type Requirements,
  type Suggestion,
  type WordRole,
} from './generate';
import { isListWord, isMadeUpNoun, madeUpNouns, pools, twoLetter } from './grammar';
import { FAR_SHIFT_LETTERS, isFarShift } from './keyboard';
import { cryptoRandom, everyOutcome, randomInt, type RandomSource } from './random';
import { scoreCold } from './score';
import { rawBits, strengthBits } from './strength';
import { dropVowels, letterCount, normalizeSentence, plural, sentenceLengthProblem, smallWords, trimInterior, wordSpans } from './text';
import { applyTwists, BUILT_IN_MAPPINGS, type AppliedTwist, type Mapping } from './twists';

export type ShrinkStyle = 'none' | 'vowels' | 'ends';

/** How a sentence is fitted to the rules, and what each option is until the user changes it. */
export const DEFAULT_SENTENCE_OPTIONS = {
  /** How long words are shrunk: kept, vowels dropped, or first + last consonant. */
  shrink: 'vowels' as ShrinkStyle,
  /** Shrink words this long or longer. */
  shrinkFrom: 6,
  /** When compressing toward the target, words may be dropped entirely. */
  allowDropping: true,
  /** Small words like "for", "the", "of" become one capital letter. */
  smallWordInitials: true,
  /** Compress toward this many characters (null = only the site maximum). */
  targetLength: null as number | null,
  /** Pad a sentence that is under the site's minimum, after every word has been kept whole. */
  padding: true,
  /** The self-describing tag that ends the padding: "%50" (total length), "@3" (a factor of the length before it), or none. */
  lengthTag: 'total' as LengthTag,
};
export type SentenceOptions = typeof DEFAULT_SENTENCE_OPTIONS;

/** The range of "Shrink words of N+ letters" and of "Compress toward N characters" (up to the longest password the tool makes), for every front end. */
export const SHRINK_FROM_RANGE = { min: 2, max: 20 } as const;
export const TARGET_LENGTH_RANGE = { min: 1, max: MAX_LENGTH } as const;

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

/** Everything one call to fromSentence shares between its attempts, as the attempts that draw one separator see it. */
type Context = ReturnType<typeof contextsFor>[number];

/** A context per separator an attempt may draw: the closing marks and the swaps never produce the separator. */
function contextsFor(sentence: ReturnType<typeof sentenceLevel>, own: boolean, req: Requirements, opts: SentenceOptions, active: readonly Mapping[], rng: RandomSource, work: FitWork) {
  const allowed = allowedSymbolSet(req);
  const separators = separatorsFor(req);
  // Every separator Auto draws from is one symbol and takes the same room, so the attempts share one compression cache.
  const ladders = laddersFor(req, opts, separators[0]!.length, work);
  return separators.map((separator) => {
    const all = usableMappings(active, req, separator);
    return {
      /** The sentence's words, after step 1a, and each word's part of speech (a drawn sentence) or 'yours'. */
      base: sentence.words,
      roles: sentence.roles,
      /** The sentence to remember: as typed or drawn, with step 1a's number and made-up nouns. */
      hint: sentence.hint,
      /** What step 1a did, said on every card. */
      sentenceSteps: sentence.steps,
      /** The user's own sentence (typed or edited), rather than one the tool drew: the messages say "your sentence". */
      own,
      req,
      opts,
      /** This attempt's separator, and the separators every password's is drawn from. */
      separator,
      separators,
      /** What the draw adds to every password's bits: log2 of the number of separators. */
      drawBits: separatorBits(separators),
      /** The symbols a password's closing mark is drawn from, and the message when closing marks are needed but none can be used. */
      closingChoices: closingChoices(req, allowed, separator),
      closingProblem: noClosingProblem(allowed, separator),
      /** The usable mappings, and the subsets that supply a digit or a symbol. */
      mappings: { all, digit: all.filter((m) => /[0-9]/.test(m.to)), symbol: all.filter((m) => [...m.to].some(isSymbol)) },
      /** The whole list in force in this session, for counting where swaps could have landed. */
      active,
      rng,
      /** The compression ladders, shared across attempts. */
      ladders,
      /** What is left of the batch's fitting work (FIT_BUDGET). */
      work,
    };
  });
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
const describeTwist = (t: AppliedTwist) => `${t.mapping.from} → ${t.mapping.to || '–'} in “${t.before}”`;
/** Letters the uppercase rule can count on: a made-up noun is never recased, so only its capitals count. Counted once per token, which is never changed: the ladder asks at every step. */
const lettersOf = memo((t: Token) => (t.kind === 'madeUp' ? countUpper(t.text) : letterCount(t.text)));
const tokenLetters = (ts: readonly Token[]) => ts.reduce((n, t) => n + lettersOf(t), 0);

/** The positions of the tokens that pass, longest first. */
const longestFirst = (tokens: readonly Token[], pass: (t: Token) => unknown): number[] =>
  tokens.flatMap((t, i) => (pass(t) ? [i] : [])).sort((a, b) => tokens[b]!.text.length - tokens[a]!.text.length);

/** The tokens at these positions changed, all but the first `keep` of them, and fewer while the change leaves under `minLetters` letters: a change never removes the letters the uppercase rule needs. */
function changed(tokens: readonly Token[], at: readonly number[], keep: number, minLetters: number, change: (t: Token) => Token): Token[] {
  for (; ; keep++) {
    const out = tokens.map((t, i) => (at.indexOf(i) >= keep ? change(t) : t));
    if (keep >= at.length || tokenLetters(out) >= minLetters) return out;
  }
}

/** A uniform k-subset of these positions: k draws without putting any back. */
function drawSubset(positions: readonly number[], k: number, rng: RandomSource): number[] {
  const pool = [...positions];
  return Array.from({ length: k }, () => pool.splice(randomInt(pool.length, rng), 1)[0]!);
}

/**
 * Deliberate swaps for typing ease on the words still whole: a shortened
 * word is already changed, and an initial, number or padding is not a word
 * to swap. Skipped altogether if the swaps would leave too few letters for
 * the uppercase rule ("bricks" -> "brix" drops two).
 */
function easeWhole(state: readonly Token[], req: Requirements): readonly Token[] {
  if (!req.easeSwaps) return state;
  const eased = state.map(easedToken);
  return tokenLetters(eased) >= req.minUppercase ? eased : state;
}
/** A whole word with its deliberate swap, once per token: every rung of a ladder asks, and most of a rung's tokens are the rung above's. */
const easedToken = memo((t: Token): Token => (t.kind === 'word' && t.text === t.original ? { ...t, text: easedText(t.original) } : t));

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
  let chosen = [...eligible].sort((a, b) => cost(a) - cost(b)).slice(0, k);
  if (!keeps(chosen)) return count > 1 ? randomInitials(tokens, count - 1, minLetters, rng) : tokens;
  for (let tries = 0; tries < 64; tries++) {
    const draw = drawSubset(eligible, k, rng);
    if (!keeps(draw)) continue;
    chosen = draw;
    break;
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
    const draw = drawSubset(eligible, k, rng);
    const out = tokens.map((t, i): Token => (draw.includes(i) ? { ...t, text: twoLetter(t.original), kind: 'shorthand' } : t));
    if (tokenLetters(out) >= minLetters) return out;
  }
  return tokens;
}

/** How many attempts a batch makes per password asked for before it settles for fewer. */
export const MAX_ATTEMPTS_PER_SUGGESTION = 3;

/**
 * How far a batch that came up short walks the outcomes of an attempt to
 * find every version of its sentence: this many outcomes, and this much
 * fitting work (an eighth of FIT_BUDGET, some tens of milliseconds). A short
 * sentence with little to vary has from one outcome to a few hundred (one
 * per separator, times the draws of the states the search tried on its
 * way); past either limit the batch says how many versions came up, not how
 * many there are.
 */
export const MAX_VERSION_WALK = 512;
const VERSION_WALK_WORK = 500_000;

/**
 * A finished candidate before scoring: everything a Suggestion carries that
 * the search and the duplicate check need, and what checkRequirements is
 * told about how the rules were met. Step 8 adds the scores to the drafts
 * that are kept.
 */
type Draft = Pick<Suggestion, 'password' | 'hint' | 'words' | 'steps' | 'twists'> & Omit<CheckContext, 'separator'>;

/** One compression state finished, or a whole attempt: its draft, or the problem that stopped it. */
interface Fitted {
  draft?: Draft;
  problem?: string;
  /** How long the state came out, also when another rule failed, so the search can still steer by length. */
  length?: number;
  /** The state was already under the minimum length; more compression cannot help. */
  tooShort?: boolean;
  /** The state came out as one of the most common passwords: said over a length problem, which would hide why. */
  common?: boolean;
  /** The attempt's password is over the length it was compressed toward. */
  missedTarget?: boolean;
}

/**
 * One step down the compression ladder: the state after one small change,
 * or nothing when no more can be done. Never removes the last letters the
 * uppercase rule needs. The step depends on the state alone, which is what
 * lets ladders that meet share what follows (fitLength).
 */
function compressor(req: Requirements, opts: SentenceOptions): (from: Token[]) => Token[] | undefined {
  const minLetters = Math.max(1, req.minUppercase);
  let tokens: Token[] = [];
  let letters = 0;
  const replace = (i: number, t: Token) => tokens.map((x, j) => (j === i ? t : x));
  const without = (i: number) => tokens.filter((_, j) => j !== i);
  /** The state keeps the letters it needs with this token taken out, or with another in its place: asked of the count, not of a state built to be counted, which made a step of a long sentence quadratic. */
  const spares = (out: Token, put?: Token) => letters - lettersOf(out) + (put ? lettersOf(put) : 0) >= minLetters;
  // The state's words, longest first: sorted once per step, for the three actions that ask.
  let words: number[] | undefined;
  /** The longest word that `change` changes and that can spare the letters, changed. */
  const onLongestWord = (change: (t: Token) => Token | false) => () => {
    for (const i of (words ??= longestFirst(tokens, (t) => t.kind === 'word'))) {
      const to = change(tokens[i]!);
      if (to && spares(tokens[i]!, to)) return replace(i, to);
    }
    return undefined;
  };
  const shorter = (shorten: (text: string) => string) => (t: Token) => shorten(t.text) !== t.text && { ...t, text: shorten(t.text) };

  const actions: (() => Token[] | false | undefined)[] = [
    // Drop vowels from the longest word that can spare them.
    onLongestWord(shorter(dropVowels)),
    // Trim an interior letter from the longest word, down to two letters.
    onLongestWord(shorter(trimInterior)),
    // Long numbers keep their leading digits ("2026" -> "20").
    () => {
      const i = longestFirst(tokens, (t) => t.kind === 'number' && t.text.length > 1)[0];
      return i !== undefined && replace(i, { ...tokens[i]!, text: tokens[i]!.text.slice(0, -1) });
    },
    // Small words carry the least meaning, so they go first.
    () => {
      const i = opts.allowDropping && tokens.length > 1 ? tokens.findIndex((t) => t.small) : -1;
      return i >= 0 && spares(tokens[i]!) && without(i);
    },
    // The longest word becomes a capital initial.
    onLongestWord((t) => t.text.length > 1 && toInitial(t)),
    // Last resort: drop the shortest piece, keeping at least two. Prefer
    // spare numbers (beyond the digits rule) over words with letters.
    () => {
      if (!opts.allowDropping || tokens.length <= 2) return undefined;
      const digits = countDigits(tokens.map((t) => t.text).join(''));
      const spare = (t: Token) => Number(t.kind === 'number' && digits - t.text.length >= req.minDigits);
      const order = tokens
        .map((t, i) => [t, i] as const)
        .filter(([t]) => spares(t))
        .sort((a, b) => a[0].text.length - b[0].text.length || spare(b[0]) - spare(a[0]));
      return order[0] && without(order[0][1]);
    },
  ];

  return (from) => {
    tokens = from;
    letters = tokenLetters(from);
    words = undefined;
    // The first action that can still compress the state takes the step.
    for (const action of actions) {
      const next = action();
      if (next) return next;
    }
    return undefined;
  };
}

/**
 * The compression ladder, one small change at a time, from least to most
 * compressed. Each state is a full token list. Stops when nothing more can
 * be done.
 */
export function* compressions(start: Token[], req: Requirements, opts: SentenceOptions): Generator<Token[]> {
  const step = compressor(req, opts);
  for (let next: Token[] | undefined = start; next; next = step(next)) yield next;
}

/**
 * Fitting is bounded by work, counted and never timed: a batch may spend
 * FIT_BUDGET units, and when they are spent the attempt in hand goes
 * straight to the last step of backing off and no other is made: the batch
 * ends with the passwords it has, or with that attempt's problem. A
 * compression step costs a unit per token of its state, a rung walked one
 * unit, and a state finished FINISH_WORK and three per character: about a
 * third of a microsecond a unit on a desktop, so a second at the most. A
 * batch of twenty from a dozen words spends some tens of thousands. What
 * reaches the budget is a long sentence under rules no state of it meets:
 * backing off then searches again for every count of initials, of
 * two-letter words and of words kept whole, in every attempt, and fifty
 * words took a minute.
 */
export const FIT_BUDGET = 4_000_000;
const FINISH_WORK = 64;

/**
 * One rung of a compression ladder: a state, the length it joins to before
 * it is finished, and the rung under it once that has been asked for (null
 * at the foot).
 */
interface Rung {
  state: Token[];
  bare: number;
  below?: Rung | null;
}

/** Finishing can shorten a state by at most a few characters (digit twists like "for" -> "4"): the slack on a bare length. */
const finishSlack = (req: Requirements) => 2 * (req.minDigits + req.minSymbols) + 4;

/** The rungs one batch keeps; a full cache starts afresh, and the rungs in use stay linked. A ladder has a rung per letter or word taken out, so this is many ladders of the longest sentence. */
const LADDER_CACHE_LIMIT = 8192;

/**
 * A batch's compression ladders. The step from a state depends on the state
 * alone, so ladders from different starts that reach the same state are one
 * ladder from there on: every state is a rung, kept by what its tokens are,
 * and the rung under it is worked out once, when first asked for. Backing
 * off keeps one more word whole each time, and each of those ladders joins
 * the one before within a few steps; walked apart, each from its start, a
 * sentence of fifty words took seconds per attempt.
 */
function laddersFor(req: Requirements, opts: SentenceOptions, separatorLength: number, work: FitWork) {
  const step = compressor(req, opts);
  const slack = finishSlack(req);
  const rungs = new Capped<Rung>(LADDER_CACHE_LIMIT);
  // A token as a small number, by what it is: equal tokens made on different paths are the same token.
  const ids = new Map<string, number>();
  const idOf = memo((t: Token) => {
    const key = `${t.kind}:${t.small ? 1 : 0}:${t.role}:${t.text}:${t.original}`;
    if (!ids.has(key)) ids.set(key, ids.size);
    return ids.get(key)!;
  });
  const bare = (ts: readonly Token[]) => easeWhole(ts, req).reduce((n, t) => n + t.text.length, 0) + Math.max(0, ts.length - 1) * separatorLength;
  const rungOf = (state: Token[]): Rung => rungs.take(state.map(idOf).join(), () => ({ state, bare: bare(state) }));
  /** The rung under this one: none when the state is already clearly under the minimum (nothing shorter can be useful), or when no more can be done. */
  const below = (rung: Rung): Rung | null => {
    if (rung.below === undefined) {
      const next = rung.bare < req.minLength - slack ? undefined : step(rung.state);
      rung.below = next ? rungOf(next) : null;
      work.left -= 2 * rung.state.length;
    }
    return rung.below;
  };
  return { rungOf, below };
}

/**
 * A made-up noun: one the tool drew into a noun slot or swapped in. A word
 * the user typed is their own word, even when it is spelled like a key roll
 * ("were", "trio", "port").
 */
const madeUpAt = (word: string, role: WordRole) => role === 'noun' && isMadeUpNoun(word);

function attempt(ctx: Context): Fitted {
  const { base, roles, req, opts, rng } = ctx;
  const minLetters = Math.max(1, req.minUppercase);
  const small = smallWords();
  // 1-2. Tokens, initials and shorthand.
  let start: Token[] = base.map((w, i) => ({
    text: w,
    original: w,
    kind: isNumber(w) ? 'number' : madeUpAt(w, roles[i]!) ? 'madeUp' : 'word',
    small: small.has(w),
    role: roles[i]!,
  }));
  // Small words become initials, but never the letters the uppercase rule needs: the longest stay whole until enough remain.
  if (opts.smallWordInitials) start = changed(start, longestFirst(start, (t) => t.kind === 'word' && t.small), 0, minLetters, toInitial);
  // Random initials, shorthand and the shrink style are deliberate, but if
  // together they leave the sentence under the minimum length, back off:
  // first keep the longest words whole, then use less shorthand, then fewer
  // initials.
  const shrink = opts.shrink === 'vowels' ? dropVowels : opts.shrink === 'ends' ? twoLetter : (text: string) => text;
  // 3. Shrink long words in the chosen style, keeping the `keepWhole` longest ones whole.
  const shrinkableOf = (whole: Token[]) => longestFirst(whole, (t) => t.kind === 'word' && t.text.length >= opts.shrinkFrom && shrink(t.text) !== t.text);
  const shaped = (whole: Token[], keepWhole: number) => changed(whole, shrinkableOf(whole), keepWhole, req.minUppercase, (t) => ({ ...t, text: shrink(t.text) }));
  const typedForms = (initials: number, shorthand: number) => randomShorthand(randomInitials(start, initials, minLetters, rng), shorthand, minLetters, rng);
  let result: Fitted = { problem: 'Could not fit this sentence to the requirements.' };
  /** One step of backing off, fitted: these typed forms with the `keepWhole` longest words whole. True when it is not too short. */
  const backOff = (formed: Token[], keepWhole: number, count: number, short: number) => {
    result = fitLength(shaped(formed, keepWhole), ctx);
    const backedOff = [keepWhole > 0 && 'kept some long words whole', short < req.shorthand && 'typed fewer words as two letters', count < req.initials && 'used fewer random initials'];
    for (const what of backedOff) if (what) result.draft?.steps.push(`${what} to reach the minimum length`);
    return !result.tooShort;
  };
  // 7. The sentence cannot supply the minimum on its own: keep every word
  // whole, keep the chosen initials and shorthand, and pad the rest.
  const padded = () => (result.tooShort && opts.padding ? fitLength(shaped(typedForms(req.initials, req.shorthand), Infinity), ctx, true) : result);
  for (let count = req.initials; count >= 0; count--) {
    for (let short = req.shorthand; short >= 0; short--) {
      const formed = typedForms(count, short);
      const shrinkable = shrinkableOf(formed).length;
      for (let keepWhole = 0; keepWhole <= shrinkable; keepWhole++) {
        if (backOff(formed, keepWhole, count, short)) return result;
        if (ctx.work.left > 0) continue;
        // Out of work (FIT_BUDGET): straight to the last step of backing off, the sentence as typed with every word whole.
        const last = count === 0 && short === 0 && keepWhole === shrinkable;
        return !last && backOff(start, shrinkableOf(start).length, 0, 0) ? result : padded();
      }
    }
  }
  return padded();
}

function fitLength(start: Token[], ctx: Context, pad = false): Fitted {
  const { req, opts, ladders, work } = ctx;
  // Compress one step at a time and keep the least-compressed state whose
  // finished password fits. Finishing is exact, so there is no guessing.
  const limit = Math.max(req.minLength, Math.min(req.maxLength, opts.targetLength ?? req.maxLength));
  // Finishing is the costly part, so skip states whose bare joined length is
  // still clearly too long.
  const slack = finishSlack(req);
  const candidates: Rung[] = [];
  let foot = ladders.rungOf(start);
  for (let rung: Rung | null = foot; rung; rung = ladders.below(rung)) {
    foot = rung;
    work.left--;
    if (rung.bare <= limit + slack) candidates.push(rung);
  }
  // If every state is far too long, finish the most compressed one for an exact message.
  if (candidates.length === 0) candidates.push(foot);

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
  const finished = new Map<number, Fitted>();
  const fin = (i: number): Fitted => {
    if (!finished.has(i)) {
      work.left -= FINISH_WORK + 3 * candidates[i]!.bare + 24 * candidates[i]!.state.length;
      finished.set(i, finish(candidates[i]!.state, limit, ctx, pad));
    }
    return finished.get(i)!;
  };
  const fits = (f: Fitted): f is Fitted & { draft: Draft; length: number } => !!f.draft && f.length! <= limit;
  const shortEnough = (f: Fitted) => !!f.tooShort || (f.length !== undefined && f.length <= limit);

  // The first state that is short enough; past the end when even the most compressed is over the target.
  let lo = 0;
  let hi = candidates.length - 1;
  if (!shortEnough(fin(hi))) lo = hi = candidates.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (shortEnough(fin(mid))) hi = mid;
    else lo = mid + 1;
  }

  let best: Fitted | undefined;
  let bestAt = -1;
  let short: Fitted | undefined;
  let broken: Fitted | undefined;
  // The least compressed state that fits: from the boundary on, until the states are under the minimum.
  for (let i = hi; i < candidates.length && !best && !short; i++) {
    const f = fin(i);
    if (fits(f)) [best, bestAt] = [f, i];
    else if (f.tooShort) short = f;
    else if (!f.draft) broken ??= f;
  }
  // Else the most compressed state still over the target that keeps every rule. A less compressed one is longer
  // still, so the first found decides: within the maximum it is kept, over it the sentence needs padding or fewer words.
  for (let i = hi - 1; i >= 0 && !best; i--) {
    const f = fin(i);
    if (!f.draft) broken ??= f;
    else if (f.length! > req.maxLength && short) return { problem: short.problem, tooShort: true }; // the state under the minimum is the one padding can complete
    else best = f;
  }
  if (!best) return short && !broken?.common ? { problem: short.problem, tooShort: true } : { problem: broken!.problem };
  if (best.length! > req.maxLength) {
    return { problem: `Even compressed, ${ctx.own ? 'your' : 'the'} sentence makes ${best.length} characters, over the ${req.maxLength} maximum. ${ctx.own ? 'Use fewer words or raise the maximum' : 'Raise the maximum, or require fewer characters'}.` };
  }
  // 7a. Shortest, with no length to compress toward (which wins): further down the ladder while the figure still
  // reaches the target. The figure falls as the ladder compresses, so the search is binary, and asks each state once.
  // Never while padding: the sentence is under the minimum already, and shorter words would only be padded back up.
  if (req.shortest && opts.targetLength === null && bestAt >= 0 && !pad) {
    const reaches = (i: number) => {
      const f = fin(i);
      return fits(f) && scoreCold(f.draft.password, f.draft.hint, ctx.active).bits + ctx.drawBits >= req.targetBits;
    };
    let a = bestAt;
    let b = reaches(bestAt) ? candidates.length - 1 : bestAt;
    while (a < b) {
      const mid = (a + b + 1) >> 1;
      if (reaches(mid)) a = mid;
      else b = mid - 1;
    }
    const { draft, length } = fin(a);
    if (a > bestAt) return { draft: { ...draft!, steps: [...draft!.steps, `compressed to ${length} characters, the shortest that still reaches the ${req.targetBits}-bit target`] } };
  }
  return { draft: best.draft, missedTarget: opts.targetLength !== null && best.length! > limit };
}

/** Steps 4-7 on one compression state: deliberate swaps, required digits and symbols, random twists, case and joining, and padding when asked. Not scored: see `scored`. */
function finish(state: readonly Token[], limit: number, ctx: Context, pad = false): Fitted {
  const { base, req, opts, separator, mappings, rng, own } = ctx;
  // This password's own closing mark, drawn from the allowed comfortable symbols other than the separator: before
  // anything else, used or not. A walk of every outcome (everyOutcome) takes it only where it is typed: a mark that is
  // not in the password is not another version of it.
  const marks = ctx.closingChoices;
  let drawn = marks.length && !rng.choose ? marks[randomInt(marks.length, rng)] : undefined;
  const closing = () => (marks.length ? (drawn ??= marks[randomInt(marks.length, rng)]) : undefined);
  let { hint } = ctx;
  // Deliberate swaps first, so random swaps land on the words as typed.
  const typed = easeWhole(state, req);
  // Capitalise next: twists only match lowercase letters, so the capitals
  // the uppercase rule needs can never be swapped away.
  // The first word that can take it, like a sentence: the start types fastest (one Shift, then no case change). A
  // made-up noun keeps its case; Shift reach prefers a word one hand can capitalise.
  const capitalised = applyUppercase(typed.map((t) => t.text), req.minUppercase, (i) => typed[i]!.kind === 'madeUp', req.shiftReach);
  let tokens: Token[] = typed.map((t, i) => ({ ...t, text: capitalised[i]! }));
  const texts = () => tokens.map((t) => t.text);
  const glueOf = (ts: readonly Token[]) =>
    ts.map((t, i) => req.glue && i < ts.length - 1 && ts[i + 1]!.kind !== 'fluff' && (t.kind === 'number' || (t.kind === 'initial' && t.small))); // never onto padding: the padding plan budgeted a separator before each piece
  /** Swaps on the words still words, the tokens retyped with them. */
  const twist = (count: number, from: readonly Mapping[], minDelta = -1000, maxDelta = 1000) => {
    const r = applyTwists(texts(), { skip: (i: number) => tokens[i]?.kind !== 'word', count, mappings: from, minDelta, maxDelta }, rng);
    tokens = tokens.map((t, i) => ({ ...t, text: r.words[i]! }));
    return r.applied;
  };
  const numberToken = (n: string): Token => ({ text: n, original: n, kind: 'number', small: false, role: 'num' });
  const added: string[] = [];

  // 4a. Required digits: half the time digit twists first, then a random number, at the start or the end.
  let digitTwists: AppliedTwist[] = [];
  const digitsShort = req.minDigits - countDigits(texts().join(''));
  if (digitsShort > 0) {
    if (randomInt(2, rng) === 0) digitTwists = twist(Math.min(digitsShort, MAX_RULE_TWISTS), mappings.digit);
    const missing = Math.max(0, req.minDigits - countDigits(texts().join('')));
    if (missing > 0) {
      // A comfortable number of exactly the missing length: close-together digits. It goes in front or at the end,
      // and into the hint at the same place, since it is part of what there is to remember.
      const options = pools(req.comfort, missing).num.filter((x) => x.length === missing);
      const n = options[randomInt(options.length, rng)]!;
      const inFront = randomInt(2, rng) === 0;
      tokens = inFront ? [numberToken(n), ...tokens] : [...tokens, numberToken(n)];
      hint = inFront ? `${n} ${hint}` : `${hint} ${n}`;
      added.push(`added ${n} ${inFront ? 'in front' : 'at the end'} for the digit rule`);
    }
  }

  // 4b. Required symbols: separators count, then symbol twists, then closing marks.
  const glue = glueOf(tokens);
  const sepSymbols = isSymbol(separator) ? glue.slice(0, -1).filter((g) => !g).length : 0;
  const symbolsShort = () => Math.max(0, req.minSymbols - sepSymbols - countSymbols(texts().join('')));
  // Some of the rule by swaps, the rest by closing marks: how many swaps is drawn at random, up to the cap.
  const symbolSwaps = symbolsShort() > 0 ? randomInt(Math.min(symbolsShort(), MAX_RULE_TWISTS) + 1, rng) : 0;
  const symbolTwists = symbolSwaps > 0 ? twist(symbolSwaps, mappings.symbol) : [];
  if (symbolsShort() > 0 && !marks.length) return { problem: ctx.closingProblem, length: joinTokens(texts(), glue, separator).length };
  const endSymbol = symbolsShort() > 0 ? closing()!.repeat(symbolsShort()) : '';

  // 5. The user's random twists, kept inside the length limits (and the target).
  const current = joinTokens(texts(), glue, separator).length + endSymbol.length;
  // The minimum, or half the time one more, never above the maximum.
  const twists = twist(Math.min(MAX_TWISTS, req.twists + (req.twists > 0 ? randomInt(2, rng) : 0)), mappings.all, req.minLength - current, Math.max(limit, current) - current);

  // 6. Case, join, closing marks.
  let ending = endSymbol;
  const joined = () => trimSeparators(joinTokens(texts(), glueOf(tokens), separator) + ending, separator);
  let password = joined();

  // 7. Padding, when the sentence cannot supply the minimum on its own.
  let fluff: FluffPlan | undefined;
  if ([...password].length < req.minLength && pad) {
    // Never the separator, which the edge trim would remove from the end and which would blur the tag.
    const comfortable = comfortableSymbols(req).filter((c) => c !== separator);
    // What padding may repeat: a digit a swap left in a word, else a symbol one did.
    const [repeatable] = [/[0-9]/, /[^a-zA-Z0-9]/].flatMap((made) => {
      const tokenIndex = tokens.findIndex((t) => t.kind === 'word' && made.test(t.text));
      return tokenIndex < 0 ? [] : [{ tokenIndex, char: tokens[tokenIndex]!.text.match(made)![0] }];
    });
    const p = pools(req.comfort, 1);
    fluff = planFluff({
      length: [...password].length,
      min: req.minLength,
      max: req.maxLength,
      separator,
      tag: opts.lengthTag,
      totalSymbol: lengthTagSymbol('total', comfortable),
      factorSymbol: lengthTagSymbol('factor', comfortable),
      mark: comfortable.includes('!') ? '!' : closing(),
      repeatable,
      words: [...p.adj, ...p.noun],
      rng,
    });
    const remembered: string[] = [];
    for (const piece of fluff?.pieces ?? []) {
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
    password = joined();
    if (remembered.length) hint = `${hint} ${remembered.join(' ')}`;
  }
  const length = [...password].length;
  const the = own ? 'Your' : 'The';
  if (length < req.minLength) return { problem: `${the} sentence makes ${length} characters, under the ${req.minLength} minimum. ${own ? 'Add a few words' : 'Turn padding on'} or lower the minimum.`, tooShort: true };
  if (countUpper(password) < req.minUppercase) {
    return { problem: `${the} sentence does not have ${req.minUppercase} letters to capitalise. ${own ? 'Add a word' : 'Raise the maximum length or use fewer initials and two-letter words'}.`, length };
  }
  if (countLower(password) < req.minLowercase) {
    return { problem: `${the} sentence does not leave ${plural(req.minLowercase, 'lowercase letter')} beside its ${plural(req.minUppercase, 'capital')}. ${own ? 'Add a word' : 'Raise the maximum length'}, or require fewer capitals.`, length };
  }
  const rank = commonRank(password);
  if (rank !== undefined) {
    return { problem: `${the} sentence makes "${password}". ${commonPasswordProblem(rank)}. ${own ? 'Use a longer or less usual sentence' : 'Generate a new sentence'}.`, length, common: true };
  }

  const quoted = (words: readonly string[]) => words.map((w) => `“${w}”`).join(', ');
  /** "shortened: “sweets” → “swts”": the state's tokens that pass, each with what it is typed as, or nothing when there are none. */
  const retyped = (label: string, pass: (t: Token) => boolean) => {
    const as = state.filter(pass).map((t) => `“${t.original}” → “${t.text}”`);
    return as.length ? `${label}: ${as.join(', ')}` : '';
  };
  const inits = state.filter((t) => t.kind === 'initial');
  const capitals = state.filter((t) => t.kind === 'madeUp' && countUpper(t.text) > 0);
  const dropped = base.filter((w) => !state.some((t) => t.original === w));
  const forced = [...digitTwists, ...symbolTwists];
  const steps = [
    ...ctx.sentenceSteps,
    retyped('shortened', (t) => (t.kind === 'word' || t.kind === 'number') && t.text !== t.original),
    retyped('capital initials', (t) => t.kind === 'initial'),
    retyped('typed as two letters, first and last consonant', (t) => t.kind === 'shorthand'),
    dropped.length ? `dropped to fit: ${quoted(dropped)}` : '',
    ...added,
    forced.length ? `for the ${[digitTwists.length && 'digit', symbolTwists.length && 'symbol'].filter(Boolean).join(' and ')} rule: ${forced.map(describeTwist).join(', ')}` : '',
    endSymbol ? `ended with “${endSymbol}” for the symbol rule` : '',
    fluff ? describeFluff(fluff, req.minLength) : '',
  ].filter(Boolean);

  return {
    length,
    draft: {
      password,
      hint,
      words: tokens.map((t) => ({ text: t.text, original: t.original, slot: t.role })),
      steps,
      twists,
      endSymbol: ending,
      uppercaseHow: inits.length ? `capital initials: ${inits.map((t) => t.text).join(' ')}` : capitals.length ? `made-up nouns in capitals: ${capitals.map((t) => t.text).join(' ')}` : undefined,
      digitsHow: digitTwists.length ? `twisted ${digitTwists.map(describeTwist).join(', ')}` : undefined,
      symbolsHow: symbolTwists.length ? `twisted ${symbolTwists.map(describeTwist).join(', ')}` : undefined,
    },
  };
}

/** Step 8, on a draft that is kept: the cold score over the session's list plus the separator's draw, Strength and Raw from the password alone, and the rule checks. */
function scored({ password, hint, words, steps, twists, ...how }: Draft, ctx: Context): Suggestion {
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
    checks: checkRequirements(password, ctx.req, { separator: ctx.separator, ...how }),
  };
}

/** A typed sentence: the user's own, or a drawn one they edited. */
export function fromSentence(sentence: string, req: Requirements, opts: SentenceOptions = DEFAULT_SENTENCE_OPTIONS, options: GenerateOptions = {}): SentenceResult {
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
  const warnings = words.length < 4 ? ['Short sentences are easier to guess. Four or more words, ideally not a famous quote or lyric, is much safer.'] : [];
  // The hint is the sentence as the user typed it, with whitespace tidied: what they should remember.
  return fit(words, words.map(() => 'yours'), sentence.trim().replace(/\s+/g, ' '), true, req, opts, options, warnings);
}

/** A sentence the tool drew (generate.ts's drawSentence), as drawn: its words are already the tool's, with their parts of speech. */
export function fitDrawn(sentence: GeneratedSentence, req: Requirements, opts: SentenceOptions = DEFAULT_SENTENCE_OPTIONS, options: GenerateOptions = {}): SentenceResult {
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
  // A digit required means a leading number, as for a drawn sentence: the box reads "Always on while digits are required" (item 10).
  if ((req.includeNumber || req.minDigits > 0) && !w.some(isNumber)) {
    const options = pools(req.comfort, req.minDigits).num;
    const n = options[randomInt(options.length, rng)]!;
    w = [n, ...w];
    r = ['num', ...r];
    hint = `${n} ${hint}`;
    steps.push(`added ${n} in front: a leading number`);
  }
  const need = req.madeUp - w.filter((x, i) => madeUpAt(x, r[i]!)).length;
  if (need > 0) {
    const nouns = w.flatMap((x, i) => ((r[i] === 'noun' || r[i] === 'yours') && isListWord('noun', x) ? [i] : []));
    const chosen = drawSubset(nouns, Math.min(need, nouns.length), rng).sort((a, b) => a - b);
    const made: string[] = [];
    const nounsMadeUp = madeUpNouns();
    for (const i of chosen) {
      const noun = nounsMadeUp[randomInt(nounsMadeUp.length, rng)]!;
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
  const sentence = sentenceLevel(sentenceWords, sentenceRoles, sentenceHint, req, rng, warnings);
  const { words, roles } = sentence;
  // The batch's fitting work: its budget, or what is left of the caller's allowance when that is less.
  const budget = Math.min(FIT_BUDGET, options.work?.left ?? Infinity);
  const work: FitWork = { left: budget };
  const contexts = contextsFor(sentence, own, req, opts, mappings, rng, work);
  const separators = contexts.map((c) => c.separator);

  if (req.twists > 0 && contexts.every((c) => c.mappings.all.length === 0)) {
    const because = COMFORT_RULES.filter((rule) => req[rule.on]).map((rule) => rule.why);
    warnings.push(`Twists are on, but every enabled mapping uses a symbol this site does not allow${because.length ? ` or that ${because.join(' or ')}` : ''}.`);
  }
  if (req.separator === 'auto' && separators[0] === '' && words.length > 1 && !req.glue) {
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
  /** An attempt's password kept, unless the attempt made none or one the batch has. */
  const keep = (a: Fitted, ctx: Context) => {
    if (a.problem) problem = a.problem;
    if (!a.draft || seen.has(a.draft.password)) return;
    missedTarget ||= !!a.missedTarget;
    seen.add(a.draft.password);
    if (a.draft.endSymbol) endings.add(a.draft.endSymbol[0]!);
    suggestions.push(scored(a.draft, ctx));
  };
  let attempts = 0;
  for (; suggestions.length < req.count && attempts < req.count * MAX_ATTEMPTS_PER_SUGGESTION && work.left > 0; attempts++) {
    // One separator for the whole password, drawn before anything else about it.
    const ctx = contexts[separators.indexOf(drawSeparator(separators, rng))]!;
    keep(attempt(ctx), ctx);
  }
  // Fewer than asked for: the attempts drew what came up, which says nothing of what else there is. So every
  // outcome an attempt can have is walked, under each separator, when there are few enough to walk: the versions
  // the draws missed join the batch, and "only N fit" is then a count of them all, not of a run's luck.
  let everyVersion = false;
  if (suggestions.length > 0 && suggestions.length < req.count) {
    const walk = { left: MAX_VERSION_WALK };
    const floor = work.left - VERSION_WALK_WORK;
    const versions = contexts.map((ctx) => everyOutcome((choices) => attempt({ ...ctx, rng: choices }), walk, () => work.left > floor));
    everyVersion = work.left > floor && versions.every((found) => found);
    if (everyVersion) for (const [i, found] of versions.entries()) for (const a of found!) if (suggestions.length < req.count) keep(a, contexts[i]!);
  }
  if (options.work) options.work.left -= budget - work.left;
  if (suggestions.length === 0) throw new RequirementsError(problem ?? 'Could not fit this sentence to the requirements.');
  // A closing mark is drawn among the comfortable symbols; when none is comfortable, the one used says so. In the
  // order the site's symbols are listed, not the order the draws happened to use them (item 22).
  for (const end of [...endings].sort((a, b) => req.allowedSymbols.indexOf(a) - req.allowedSymbols.indexOf(b))) {
    const why = uncomfortable(end, req);
    if (why) warnings.push(`Every allowed symbol ${why}, so the sentence ends with "${end}".`);
  }
  const short = suggestions.filter((s) => s.twists.length < req.twists).length;
  if (short) warnings.push(fewerSwapsWarning(short, req.twists));
  if (missedTarget) warnings.push(`Some versions could not get down to ${opts.targetLength} characters while keeping the required digits and symbols.`);
  if (suggestions.length < req.count) {
    // Every version walked: these are all there are. Else what is known is how many came up, in how many attempts.
    const found = everyVersion ? (suggestions.length === 1 ? 'fits' : 'fit') : `came up in ${plural(attempts, 'attempt')}`;
    warnings.push(`Only ${plural(suggestions.length, 'different version')} ${found}; add twists or initials for more variety.`);
  }
  return { words, separators, suggestions, warnings };
}
