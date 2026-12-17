// Twists: symbol swaps and deliberate misspellings applied to a few letters
// of the sentence ("amber" -> "@mber", "phone" -> "fone").
//
// A twist only adds strength because *where* it lands is random. For each
// password we count every distinct way the chosen number of twists could have
// been applied, pick one uniformly, and report log2 of that count as the bits
// it added. The same table answers "how many ways were there" for a password
// scored cold from its hint.

import { Capped, memo } from './cache';
import { lookupKey } from './keyboard';
import { weightedIndex, type RandomSource } from './random';
import { letterCount, pairsOf } from './text';

export type MappingKind = 'symbol' | 'digit' | 'spelling' | 'custom';

export interface Mapping {
  from: string;
  to: string;
  kind: MappingKind;
}

export const MAPPING_KIND_LABELS: Record<MappingKind, string> = {
  symbol: 'Symbol swaps',
  digit: 'Number swaps',
  spelling: 'Misspellings',
  custom: 'Your mappings',
};

/** The built-in kinds in the order they are listed: symbol swaps, number swaps, misspellings. */
export const BUILT_IN_KINDS = ['symbol', 'digit', 'spelling'] as const satisfies readonly MappingKind[];

const pairs = (kind: MappingKind, spec: string): Mapping[] => pairsOf(spec).map(([from, to]) => ({ from, to, kind }));

// 64 built-in mappings: 12 symbol swaps, 18 number swaps, 34 misspellings.
export const BUILT_IN_MAPPINGS: readonly Mapping[] = [
  ...pairs('symbol', 'a>@ at>@ and>& l>! i>! s>$ c>( h># t>+ x>* i>| ll>!!'),
  ...pairs('digit', 'o>0 i>1 l>1 e>3 a>4 s>5 g>6 t>7 b>8 g>9 z>2 to>2 too>2 for>4 ate>8 one>1 won>1 four>4'),
  ...pairs(
    'spelling',
    `ph>f f>ph ck>k c>k ce>z qu>kw x>ks cks>x s>z z>s ee>ea ea>ee ie>ee oo>u
     ou>ow er>a ight>ite you>u are>r see>c ie>y y>ie tion>shun wh>w th>d
     ing>in ll>l tt>t ss>s pp>p le>el ei>ie ise>ize i>y`,
  ),
];

export const mappingKey = (m: Pick<Mapping, 'from' | 'to'>) => `${m.from}>${m.to}`;

/** The most characters either side of a custom swap may have: Replace is 1 to this many lowercase letters, With at most this many characters. */
export const MAX_MAPPING_LENGTH = 8;
const CUSTOM_FROM = new RegExp(`^[a-z]{1,${MAX_MAPPING_LENGTH}}$`);

/**
 * Reason a custom mapping is unusable, or undefined if it is fine. The
 * output may only use lowercase letters, digits and keyboard symbols: a
 * capital in the middle of a word would make the case alternate, which the
 * typing model never allows, and it would be silently skipped anyway.
 */
export function validateMapping(from: string, to: string): string | undefined {
  if (!CUSTOM_FROM.test(from)) return `Replace: 1-${MAX_MAPPING_LENGTH} lowercase letters.`;
  if (to.length > MAX_MAPPING_LENGTH) return `With: at most ${MAX_MAPPING_LENGTH} characters.`;
  if (to === from) return 'Replace and With are the same.';
  for (const c of to) {
    if (c === ' ') return 'With: spaces are not allowed.';
    if (/[A-Z]/.test(c)) return 'With: lowercase letters only, so the case never alternates inside a word.';
    if (!lookupKey(c)) return `With: "${c}" is not on a standard keyboard.`;
  }
  return undefined;
}

export interface AppliedTwist {
  wordIndex: number;
  mapping: Mapping;
  before: string;
  after: string;
}

export interface TwistResult {
  words: string[];
  applied: AppliedTwist[];
  /** log2 of the number of distinct results that were possible. */
  bits: number;
  /** How many distinct results were possible. */
  options: number;
}

export interface TwistOptions {
  count: number;
  mappings: readonly Mapping[];
  /** Word positions that must not be twisted (e.g. the leading number). */
  skip: (wordIndex: number) => boolean;
  /** The word that takes the opening capital: its first character stays a letter, so the capital can go there. */
  capitalAt?: number;
  /** Allowed change in total length, so the result still fits the length limits. */
  minDelta: number;
  maxDelta: number;
  /**
   * The twisted words must keep at least this many letters between them, so
   * an uppercase rule that needs N capitals can still be met afterwards.
   */
  minLetters?: number;
}

interface Candidate {
  start: number;
  end: number;
  mapping: Mapping;
}

/** One distinct way to spell a word, with the fewest twists that produce it. */
export interface Spelling {
  text: string;
  twists: number;
  /** Change in length compared with the plain word. */
  delta: number;
  /** Change in letter count compared with the plain word. */
  letters: number;
}

interface Variant extends Spelling {
  used: Candidate[];
}

function candidatesFor(word: string, mappings: readonly Mapping[], protectStart: boolean): Candidate[] {
  const out: Candidate[] = [];
  const seen = new Set<string>();
  for (const mapping of mappings) {
    const key = mappingKey(mapping);
    // A swap that replaces nothing is no swap, and "" is found at every index, the end included, for ever.
    if (!mapping.from || seen.has(key)) continue;
    seen.add(key);
    for (let start = word.indexOf(mapping.from); start >= 0; start = word.indexOf(mapping.from, start + 1)) {
      if (protectStart && start === 0 && !/^[a-z]/.test(mapping.to)) continue;
      out.push({ start, end: start + mapping.from.length, mapping });
    }
  }
  return out;
}

/**
 * The most characters written out for one word's spellings: every way of
 * placing twists on the word writes it once, and the ways grow with the
 * word's length to the power of the twists. So a word takes only as many
 * twists as this allows: three on any word up to some 20 letters (15 of
 * nothing but letters with several swaps), two up to some 40, one beyond.
 * What is left out are the spellings with more twists on that one word, for
 * the draw and for the count alike, so the count is exact for what can be
 * drawn and never above what it would be with no limit. The most any word
 * of the tool's lists needs is 7,424 characters; the budget is there for
 * the user's own sentences and for passwords read in the tester.
 */
export const SPELLING_BUDGET = 2 ** 19;

/**
 * The most twists, up to `max`, whose every placement on the word is within
 * SPELLING_BUDGET. Counted, not walked: `ways[p]` is the number of sets of
 * the current size, none overlapping another, that start at position p or
 * after it.
 */
function depthWithin(length: number, candidates: readonly Candidate[], max: number): number {
  const endsAt: number[][] = Array.from({ length }, () => []);
  for (const c of candidates) endsAt[c.start]!.push(c.end);
  let ways = new Array<number>(length + 1).fill(1); // one set of no twists
  let written = 1;
  for (let depth = 1; depth <= max && ways[0]! > 0; depth++) {
    const next = new Array<number>(length + 1).fill(0);
    for (let p = length - 1; p >= 0; p--) next[p] = endsAt[p]!.reduce((n, end) => n + ways[end]!, next[p + 1]!);
    written += next[0]!;
    if (written * length > SPELLING_BUDGET) return depth - 1;
    ways = next;
  }
  return max;
}

/**
 * Every distinct spelling of a word using up to `max` non-overlapping
 * twists. A word never disappears entirely: a spelling that would leave
 * nothing (a custom mapping deleting the whole word) is not an option.
 */
function variantsFor(word: string, candidates: readonly Candidate[], max: number): Variant[] {
  const byText = new Map<string, Variant>();
  const used: Candidate[] = [];
  /** The letters each candidate adds to the word, or takes from it. */
  const gains = candidates.map((c) => letterCount(c.mapping.to) - letterCount(c.mapping.from));
  // Each spelling is made from the one before it, one twist more: the walk is most of the work on a long word.
  const walk = (from: number, text: string, letters: number) => {
    const existing = byText.get(text);
    if (text !== '' && (!existing || existing.twists > used.length)) {
      byText.set(text, { text, twists: used.length, delta: text.length - word.length, letters, used: [...used] });
    }
    if (used.length === max) return;
    next: for (let i = from; i < candidates.length; i++) {
      const c = candidates[i]!;
      // Where the candidate is in the text as twisted so far: moved by the twists before it in the word.
      let at = c.start;
      for (const u of used) {
        if (c.start < u.end && u.start < c.end) continue next;
        if (u.start < c.start) at += u.mapping.to.length - (u.end - u.start);
      }
      used.push(c);
      walk(i + 1, text.slice(0, at) + c.mapping.to + text.slice(at + c.end - c.start), letters + gains[i]!);
      used.pop();
    }
  };
  walk(0, word, 0);
  return [...byText.values()];
}

// Spellings are memoised: fitting finishes the same words many times, and
// the cold scorer asks about the same words again. They are kept by the
// swaps a list has for the word, not by the list: fitting makes a list for
// every separator it may draw, which differ by a swap or two, and makes
// them again for the next batch, and a word none of those swaps is in has
// the same spellings under each. What is kept is capped by the spellings,
// since one long word has as many as a thousand short ones; when it is
// full, the words asked about longest ago go first.
const variantCache = new Map<string, Variant[]>();
let variantsKept = 0;
/** The most spellings kept, over every mapping list. */
export const VARIANT_CACHE_LIMIT = 2 ** 18;

/** The swaps of a list that are in a word, as one text; kept per list for the words asked about. */
const swapsIn = memo((mappings: readonly Mapping[]) => {
  const byWord = new Capped<string>(5000);
  return (word: string) => byWord.take(word, () => mappings.filter((m) => m.from && word.includes(m.from)).map((m) => `${mappingKey(m)}:${m.kind}`).join('\u0001'));
});

const spellingsKey = (word: string, mappings: readonly Mapping[], max: number, protectStart: boolean) =>
  `${max}:${protectStart ? 1 : 0}:${word}\u0000${swapsIn(mappings)(word)}`;

/** The twists a word takes of the `max` asked for, by the same key as its spellings: counting them is not free on a long word. */
const depthCache = new Capped<number>(5000);
const depthFor = (key: string, word: string, mappings: readonly Mapping[], max: number, protectStart: boolean) =>
  depthCache.take(key, () => depthWithin(word.length, candidatesFor(word, mappings, protectStart), max));

function cachedVariants(word: string, mappings: readonly Mapping[], max: number, protectStart = false): Variant[] {
  const key = spellingsKey(word, mappings, max, protectStart);
  const hit = variantCache.get(key);
  if (hit) {
    variantCache.delete(key);
    variantCache.set(key, hit); // to the end of the Map: the most recently asked about
    return hit;
  }
  // Past the budget the word takes fewer twists, and shares that list with every larger number asked for.
  const depth = depthFor(key, word, mappings, max, protectStart);
  if (depth < max) return cachedVariants(word, mappings, depth, protectStart);
  const made = variantsFor(word, candidatesFor(word, mappings, protectStart), max);
  variantCache.set(key, made);
  variantsKept += made.length;
  for (const [oldest, list] of variantCache) {
    if (variantsKept <= VARIANT_CACHE_LIMIT || list === made) break;
    variantCache.delete(oldest);
    variantsKept -= list.length;
  }
  return made;
}

/** How many spellings are kept; for tests of the cap. */
export const cachedSpellingCount = () => variantsKept;

/** Every distinct spelling of a word reachable with up to `max` twists, including the plain word at 0. */
export const spellingsOf: (word: string, mappings: readonly Mapping[], max: number, protectStart?: boolean) => readonly Spelling[] = cachedVariants;

const stateKey = (twists: number, delta: number, letters: number) => `${twists}:${delta}:${letters}`;
const parseKey = (key: string) => key.split(':').map(Number) as [number, number, number];

/** The spellings of a word that the table cannot tell apart: as many twists, the same change in length and in letters. */
interface Kind {
  twists: number;
  delta: number;
  letters: number;
  count: number;
}

/**
 * A word's spellings by kind: each kind with how many spellings are of it,
 * in the order the spellings first show them, and each spelling's kind. A
 * long word has tens of thousands of spellings and a few dozen kinds, and
 * the table is built from the kinds.
 */
function kindsFrom(variants: readonly Variant[]): { kinds: Kind[]; of: number[] } {
  const index = new Map<string, number>();
  const kinds: Kind[] = [];
  const of = variants.map(({ twists, delta, letters }) => {
    const key = stateKey(twists, delta, letters);
    if (!index.has(key)) index.set(key, kinds.push({ twists, delta, letters, count: 0 }) - 1);
    kinds[index.get(key)!]!.count++;
    return index.get(key)!;
  });
  return { kinds, of };
}
const kindsOf = memo(kindsFrom);

const PLAIN: readonly Kind[] = [{ twists: 0, delta: 0, letters: 0, count: 1 }];

// A count reads only a word's kinds, and the cold scorer counts with as many
// twists as it found in the whole password, each word's spellings up to that
// many: far more spellings than a draw ever chooses from. So the kinds are
// kept on their own and those spellings are not kept at all.
const kindCache = new Capped<readonly Kind[]>(4096);

function cachedKinds(word: string, mappings: readonly Mapping[], max: number, protectStart: boolean): readonly Kind[] {
  const key = spellingsKey(word, mappings, max, protectStart);
  const drawnFrom = variantCache.get(key);
  if (drawnFrom) return kindsOf(drawnFrom).kinds;
  return kindCache.take(key, () => {
    const depth = depthFor(key, word, mappings, max, protectStart);
    return depth < max ? cachedKinds(word, mappings, depth, protectStart) : kindsFrom(variantsFor(word, candidatesFor(word, mappings, protectStart), max)).kinds;
  });
}

/**
 * suffix[i] maps (twists, length change, letter change) to the number of
 * ways words i.. can produce it. A table only counted from (`counting`)
 * keeps a change only where a limit reads it, so with no limit on the
 * length or the letters its states are the twists alone, however many words
 * and twists there are; a table drawn from keeps all three, which is what
 * makes a draw land on the same spelling whatever the limits.
 */
function suffixOf(kinds: readonly (readonly Kind[])[], opts: TwistOptions, counting: boolean): Map<string, number>[] {
  const lengths = !counting || opts.minDelta > -Infinity || opts.maxDelta < Infinity;
  const letters = !counting || (opts.minLetters ?? 0) > 0;
  const suffix = [new Map([[stateKey(0, 0, 0), 1]])];
  for (const ofWord of [...kinds].reverse()) {
    const row = new Map<string, number>();
    for (const [key, ways] of suffix[0]!) {
      const [t, d, l] = parseKey(key);
      for (const kind of ofWord) {
        if (t + kind.twists > opts.count) continue;
        const k = stateKey(t + kind.twists, lengths ? d + kind.delta : 0, letters ? l + kind.letters : 0);
        row.set(k, (row.get(k) ?? 0) + ways * kind.count);
      }
    }
    suffix.unshift(row);
  }
  return suffix;
}

/** The letters in the twistable words before any twist. */
const lettersBefore = (words: readonly string[], opts: TwistOptions) => words.reduce((n, w, i) => (opts.skip(i) ? n : n + letterCount(w)), 0);

/** The words' spellings to draw from, and the table over them. */
function buildTable(words: readonly string[], opts: TwistOptions) {
  const plain = (word: string): Variant => ({ text: word, twists: 0, delta: 0, letters: 0, used: [] });
  const variants = words.map((word, i) =>
    opts.skip(i) ? [plain(word)] : cachedVariants(word, opts.mappings, opts.count, i === opts.capitalAt),
  );
  return { variants, suffix: suffixOf(variants.map((vs) => kindsOf(vs).kinds), opts, false), baseLetters: lettersBefore(words, opts) };
}

/** The table to count from: the same figures as the one drawn from, without the spellings. */
function countTable(words: readonly string[], opts: TwistOptions) {
  const kinds = words.map((word, i) => (opts.skip(i) ? PLAIN : cachedKinds(word, opts.mappings, opts.count, i === opts.capitalAt)));
  return { suffix: suffixOf(kinds, opts, true), baseLetters: lettersBefore(words, opts) };
}

/** The end states that use exactly `k` twists and respect the length and letter limits, and how many results they make between them. */
function endStates(table: ReturnType<typeof countTable>, opts: TwistOptions, k: number): { ends: [string, number][]; options: number } {
  const ends = [...table.suffix[0]!].filter(([key]) => {
    const [t, d, l] = parseKey(key);
    return t === k && d >= opts.minDelta && d <= opts.maxDelta && table.baseLetters + l >= (opts.minLetters ?? 0);
  });
  return { ends, options: ends.reduce((sum, [, n]) => sum + n, 0) };
}

/**
 * How many distinct results exactly `k` twists could produce on these words
 * under the given limits. This is what a password's twist bits are counted
 * from, whether at generation time or when scoring it cold from its hint.
 */
export function twistOutcomes(words: readonly string[], opts: TwistOptions, k: number): number {
  return k === 0 ? 1 : endStates(countTable(words, { ...opts, count: k }), opts, k).options;
}

/**
 * Apply `count` twists, chosen uniformly from every distinct result that
 * fits the length limits. Each word contributes one of its distinct
 * spellings, counted at the fewest twists that make it, so the count is
 * exact for the set we sample from. Falls back to fewer twists when the
 * words leave no room.
 */
export function applyTwists(words: readonly string[], opts: TwistOptions, rng: RandomSource): TwistResult {
  const table = buildTable(words, opts);
  const { variants, suffix } = table;

  for (let k = opts.count; k > 0; k--) {
    const { ends, options } = endStates(table, opts, k);
    if (options === 0) continue;

    let [twistsLeft, deltaLeft, lettersLeft] = parseKey(ends[weightedIndex(ends.map(([, n]) => n), rng)]![0]);
    const chosen = words.map((_, i) => {
      const vs = variants[i]!;
      const { kinds, of } = kindsOf(vs);
      const weights = kinds.map((v) => suffix[i + 1]!.get(stateKey(twistsLeft - v.twists, deltaLeft - v.delta, lettersLeft - v.letters)) ?? 0);
      const v = vs[weightedIndex(of.map((kind) => weights[kind]!), rng)]!;
      twistsLeft -= v.twists;
      deltaLeft -= v.delta;
      lettersLeft -= v.letters;
      return v;
    });
    const applied = chosen.flatMap((v, i) => [...v.used].sort((a, b) => a.start - b.start).map((c): AppliedTwist => ({ wordIndex: i, mapping: c.mapping, before: words[i]!, after: v.text })));
    return { words: chosen.map((v) => v.text), applied, bits: Math.log2(options), options };
  }
  return { words: [...words], applied: [], bits: 0, options: 1 };
}

export function clearSpellingCache(): void {
  variantCache.clear();
  variantsKept = 0;
  kindCache.clear();
  depthCache.clear();
}
