// Deliberate swaps for typing ease: a word that is awkward to type gets one
// fixed misspelling that removes the awkward move ("wise" -> "wyse",
// "cool" -> "cul", "lazy" -> "lasy"), instead of being filtered out.
//
// The rule, applied to a word of lowercase letters:
//   1. Awkward moves: a same-finger jump (one finger, two different keys,
//      not a roll: "ed", "un", "ki") or a long reach (LONG_REACH key widths
//      or more between consecutive keys: "w-i", "a-i", "s-o"). A word with
//      none is left alone.
//   2. Candidates: every place one EASE_RULES entry applies, never touching
//      the first letter (so the word still starts as it should and takes
//      the opening capital), never half of a double letter ("jazzy" keeps
//      its "zz"), end rules only at the very end, a hard "c" only.
//   3. A candidate counts only if it leaves fewer awkward moves, is quicker
//      to type on the rubric's time model, keeps at least 3 letters, and is
//      not a word on any list or in the language's easeExcluded
//      (language.json: it must not read as another word).
//   4. The winner leaves the fewest awkward moves, then is quickest to type;
//      ties go to the rule listed first, then the leftmost place.
//   5. A spelling two list words would share is given to neither, so the
//      swap never merges two words and the plan's count stays exact.
//
// Only the word itself goes in: not its neighbours, the separator, the
// settings or the user's mapping switches. So the swap is a fixed function
// of the word, adds no strength (it is counted as zero bits), and the cold
// scorer can recognise it from the hint alone.

import { Capped } from './cache';
import { derived } from './catalog';
import { keySeconds } from './difficulty';
import { distance, isRoll, lookupKey, pressFor } from './keyboard';
import { pairsOf } from './text';

export interface EaseRule {
  from: string;
  to: string;
  /** Only at the very end of the word ("cows" -> "cowz"). */
  end?: boolean;
  /** Not when the next letter is one of these: a soft "c" (in "ce", "ci", "cy") stays a "c". */
  notBefore?: string;
}

const rules = (spec: string, extra: Partial<EaseRule> = {}): EaseRule[] => pairsOf(spec).map(([from, to]) => ({ from, to, ...extra }));

/**
 * The misspellings a deliberate swap may use: sound-alike spellings from
 * the built-in swap list, each kept to where it still reads as the word.
 * Outputs are lowercase letters only, so a deliberate swap never adds a
 * digit or symbol, never meets the separator and never depends on which
 * symbols a site allows.
 */
export const EASE_RULES: readonly EaseRule[] = [
  ...rules('i>y ee>ea ea>ee oo>u ou>ow z>s ck>k ph>f qu>kw ight>ite'),
  { from: 'c', to: 'k', notBefore: 'eiyhk' },
  ...rules('s>z er>a ers>as ce>z cks>x ing>in ies>ys', { end: true }),
];

/** A reach this many key widths or longer between consecutive keys is awkward. */
export const LONG_REACH = 6;

export interface AwkwardMove {
  /** Index of the second key of the move. */
  at: number;
  /** The two characters, e.g. "ed". */
  keys: string;
  kind: 'same finger' | 'long reach';
}

/** The awkward moves in a run of text: same-finger jumps and long reaches. */
export function awkwardMoves(text: string): AwkwardMove[] {
  const out: AwkwardMove[] = [];
  for (let i = 1; i < text.length; i++) {
    const a = lookupKey(text[i - 1]!)?.key;
    const b = lookupKey(text[i]!)?.key;
    if (!a || !b || a === b || a.finger === 8 || b.finger === 8) continue;
    const keys = text[i - 1]! + text[i]!;
    if (a.finger === b.finger && !isRoll(a, b)) out.push({ at: i, keys, kind: 'same finger' });
    else if (distance(a, b) >= LONG_REACH) out.push({ at: i, keys, kind: 'long reach' });
  }
  return out;
}

/** Seconds to type a run of lowercase text on the difficulty rubric's time model (no Shift). */
export const typingSeconds = (text: string): number => keySeconds(text.split('').map((c) => pressFor(c).key));

export interface Ease {
  /** The word as written in the hint. */
  word: string;
  /** The word as typed. */
  text: string;
  rule: EaseRule;
  /** Where the rule applied in the word. */
  at: number;
  /** The word's awkward moves this swap takes away. */
  removed: AwkwardMove[];
}

/** Every word on the lists (words.json), and the joiner. */
const allWords = (): ReadonlySet<string> =>
  derived('ease.allWords', ({ language: { words: w } }) => new Set([...w.adjectives, ...w.nouns, ...w.verbs, ...w.adverbs, ...w.endings, ...w.prepositions, 'and']));
/** Spellings that pass the rule but read as a different word (language.json); such a word is left alone. */
const excluded = (): ReadonlySet<string> => derived('ease.excluded', (c) => new Set(c.language.language.easeExcluded));

/** Steps 1-4 of the rule, before the check that no two list words share a spelling. */
function bestEase(word: string): Ease | undefined {
  if (!/^[a-z]{3,}$/.test(word)) return undefined;
  const listed = allWords();
  const notAllowed = excluded();
  const before = awkwardMoves(word);
  if (before.length === 0) return undefined;
  const seconds = typingSeconds(word);
  let best: { ease: Ease; left: number; seconds: number } | undefined;
  for (const rule of EASE_RULES) {
    for (let at = word.indexOf(rule.from, 1); at >= 1; at = word.indexOf(rule.from, at + 1)) {
      const end = at + rule.from.length;
      if (rule.end && end !== word.length) continue;
      if (rule.notBefore && end < word.length && rule.notBefore.includes(word[end]!)) continue;
      if (word[at - 1] === rule.from[0] || word[end] === rule.from.at(-1)) continue; // half of a double letter
      const text = word.slice(0, at) + rule.to + word.slice(end);
      if (text.length < 3 || listed.has(text) || notAllowed.has(text)) continue;
      const moves = awkwardMoves(text);
      const t = typingSeconds(text);
      if (moves.length >= before.length || t >= seconds) continue;
      if (best && (moves.length > best.left || (moves.length === best.left && t >= best.seconds - 1e-12))) continue;
      // The moves the swap takes away: those it touched in the word, less any it leaves in place.
      const after = moves.filter((m) => m.at >= at && m.at <= at + rule.to.length).map((m) => m.keys);
      const removed = before.filter((m) => {
        if (m.at < at || m.at > end) return false;
        const kept = after.indexOf(m.keys);
        if (kept >= 0) after.splice(kept, 1);
        return kept < 0;
      });
      best = { ease: { word, text, rule, at, removed }, left: moves.length, seconds: t };
    }
  }
  return best?.ease;
}

/** Every list word's swap, computed once for each catalogue; spellings two words would share are dropped (step 5). `claims` holds every spelling a list word's swap would produce, shared or not. */
const listEases = () =>
  derived('ease.listEases', () => {
    const raw = [...allWords()].flatMap((w) => bestEase(w) ?? []);
    const claims = new Map<string, number>();
    for (const e of raw) claims.set(e.text, (claims.get(e.text) ?? 0) + 1);
    const kept = raw.filter((e) => claims.get(e.text) === 1);
    return { eases: new Map(kept.map((e) => [e.word, e])), plain: new Map(kept.map((e) => [e.text, e.word])), claims };
  });

/** Words of the user's own, with their swaps: kept for each catalogue, since a list word's spelling is never given to them. */
const ownCache = () => derived('ease.own', () => new Capped<Ease | null>(5000));

/** The deliberate swap for a word, or undefined when the word is fine as it is (or no swap fits the rule). */
export function easeOf(word: string): Ease | undefined {
  const { eases, claims } = listEases();
  if (allWords().has(word)) return eases.get(word);
  const own = ownCache().take(word, () => {
    const e = bestEase(word);
    // A word of your own never takes a spelling a list word already has.
    return e && !claims.has(e.text) ? e : null;
  });
  return own ?? undefined;
}

/** A word as typed with its deliberate swap; the word itself when it has none. */
export const easedText = (word: string): string => easeOf(word)?.text ?? word;

/** The list word a deliberately swapped spelling stands for; the text itself when it is not one. */
export const plainOf = (text: string): string => listEases().plain.get(text) ?? text;

/** What a swap took away, in words: "the long reach w-i", "the same-finger jump e-c". */
export function describeRemoved(e: Ease): string {
  const moves = e.removed.map((m) => `the ${m.kind === 'same finger' ? 'same-finger jump' : 'long reach'} ${m.keys[0]}-${m.keys[1]}`);
  return moves.join(' and ') || 'an awkward move';
}

export const clearEaseCache = (): void => ownCache().clear();
