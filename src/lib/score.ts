// Cold scoring: what a card or a saved entry says about a password's
// difficulty and memorability comes from this one function of the password
// and its hint, and nothing else: not the settings that made it, not how
// many suggestions were shown, not which swaps were switched on. So a
// password scores the same every time, wherever it appears. (Strength and
// Raw need only the password; see strength.ts.)
//
// The same function also gives the bits: the figure for an attacker who
// knows this tool. Each hint word is found in the password (whole,
// shortened, as a capital initial, or twisted), the hint is matched against
// the sentence templates, and the bits are log2 of the smallest space this
// tool could have drawn the sentence from (the most restrictive
// typing-comfort level that contains every word), plus the exact number of
// ways the twists could have landed, counted over the swap list in force
// (`mappings`: the session's, so one custom swap makes 65). That is the one
// figure here that depends on the session, and it is shown only there,
// never saved as a score. Length limits are not known cold and are ignored;
// the strength panel shows the exact figure for the current plan. A hint
// that is not one of the tool's sentences is scored word by word from its
// text, the same rules for every password whatever its origin: a word on
// the tool's lists is one pick from that list, any other word is
// English-like text at a fixed number of bits per letter (a repeated letter
// counted once), a capital initial is one letter, a number is its digits.
//
// A hint can only help an attacker. So a hint word that is not in the
// password adds nothing, letters and digits in the password that no hint
// word accounts for are scored as text, and the bits with a hint are never
// above the password's own text reading (the hint read off its text with
// inferredHint): if the hint reveals structure the text alone does not show
// (a swapped or shortened word), the text reading is the ceiling.
//
// Finding the hint's words never looks at the session: the fixed shortening
// rules, the built-in swap table, and failing those any spelling within a
// few single-character edits (so a word reached through a custom swap is
// the word, one step away, not a dropped word).
//
// Deliberate swaps for typing ease (ease.ts) are a fixed function of the
// word, so the scorer works them out from the hint: a word typed with its
// deliberate swap is form 'eased' and adds no bits. It is preferred over
// reading the same text as a random swap, which would overstate the bits;
// random swaps on top are counted from the swapped spelling, as the
// generator places them. A random swap that happens to produce a word's
// deliberate spelling is read as deliberate: the lower figure. Nor is a
// deliberate swap one more thing to remember: it follows from the word by
// one fixed rule, so it adds nothing to memory load and costs no
// memorability. The scorer still has to recognise it, or it would read as
// a random swap and be charged as one.

import { Capped, memo } from './cache';
import { catalog, derived } from './catalog';
import { scoreDifficulty, type Difficulty } from './difficulty';
import { comforts, grammar, initialsOf, isListWord, isMadeUpNoun, madeUpNouns, pools, shapes, twoLettersOf, type Comfort, type Slot } from './grammar';
import { typingProfile, type TypingProfile } from './keyboard';
import { twoLetter } from './language';
import { easedText, clearEaseCache } from './ease';
import { collapseRuns, isMemorableDigits, strengthFigures } from './strength';
import { dropVowels, normalizeSentence, smallWords, trimInterior } from './text';
import { builtInMappings, type Mapping } from './swaps';
import { spellingsOf, twistOutcomes, type Spelling, clearSpellingCache } from './twists';

/** 'eased': whole, with its deliberate swap for typing ease ("wise" typed "wyse"). */
export type WordForm = 'word' | 'eased' | 'short' | 'initial' | 'number' | 'dropped';

export interface ScoredWord {
  /** The hint word, normalised. */
  word: string;
  form: WordForm;
  /** The form's text before any random twist ("jptr", "wyse"); empty when the word was dropped. */
  base: string;
  /** As it appears in the password, case as typed; empty when dropped. */
  text: string;
  twists: number;
  /** Part of speech when the hint matched a sentence template. */
  slot?: Slot;
  /** Distinct options the slot was drawn from, when matched. */
  poolSize?: number;
}

/**
 * How closely the password still looks like its sentence, 0-100. Words that
 * keep their full length score 1, shortened words the fraction kept,
 * dropped words 0 (fidelity, 60 %); shorter passwords score higher
 * (brevity, 40 %: 1 at 16 characters or fewer, 0 at 48 or more); each
 * word with a random swap costs 5 points, up to 20. A word typed with its
 * deliberate swap counts as kept whole and costs nothing: the swap follows
 * from the word.
 */
export interface Memorability {
  score: number;
  /** Mean size credit over the hint words, 0-1. */
  fidelity: number;
  /** 0-1 from the password's length. */
  brevity: number;
  /** Hint words that kept their full length. */
  sameSize: number;
  /** Hint words with a random swap; deliberate swaps are not counted. */
  swappedWords: number;
  /** Points taken off for the random swaps (at most memorabilityWeights().maxSwapPenalty). */
  swapPenalty: number;
}

/** Memorability's weights (scoring.json): fidelity's and brevity's, the lengths brevity falls between, and what a random swap costs. */
export const memorabilityWeights = () => catalog().shared.scoring.memorability;

export function memorabilityOf(password: string, words: readonly ScoredWord[]): Memorability {
  const weights = memorabilityWeights();
  const credits = words.map((w) => {
    if (w.form === 'dropped') return 0;
    // A deliberately swapped word is the whole word as this tool types it ("cool" as "cul"), so its full length is its swapped spelling's.
    const full = w.form === 'eased' ? w.base : w.word;
    const kept = [...w.text].length / Math.max(1, [...full].length);
    return Math.min(1, kept);
  });
  const fidelity = credits.length ? credits.reduce((a, b) => a + b, 0) / credits.length : 0;
  const length = [...password].length;
  const brevity = Math.min(1, Math.max(0, 1 - (length - weights.shortAt) / (weights.longAt - weights.shortAt)));
  const swappedWords = words.filter((w) => w.twists > 0).length;
  const penalty = Math.min(weights.maxSwapPenalty, swappedWords * weights.swapPenalty);
  const score = Math.max(0, Math.round(100 * (weights.fidelityWeight * fidelity + weights.brevityWeight * brevity) - penalty));
  return { score, fidelity, brevity, sameSize: credits.filter((c) => c >= 1).length, swappedWords, swapPenalty: penalty };
}

export interface ColdScore {
  /** The session's figure, for an attacker who knows this tool: sentence bits plus twist bits plus initial-choice bits plus leftover bits, never above textBits. Not a score. */
  bits: number;
  /** The password's own text reading (what scoreAlone gives); the ceiling for bits, since a hint can only help an attacker. */
  textBits: number;
  /** True when the hint's figure was above textBits and bits was brought down to it. */
  capped: boolean;
  /** Bits for letters and digits in the password that no hint word accounts for, scored as text. */
  leftoverBits: number;
  /** log2 of the sentence space: the template's exact pools when the hint is one of the tool's sentences, else the words scored from their text. */
  sentenceBits: number;
  twistBits: number;
  /** Bits from which words became random initials. */
  initialBits: number;
  twistCount: number;
  twistOptions: number;
  /** Words typed with their deliberate swap for typing ease: zero bits, and nothing more to remember. */
  easedCount: number;
  /** The matched template, number included. */
  template?: Slot[];
  /** The most restrictive comfort level whose pools contain every word. */
  comfort?: Comfort;
  /** True when every hint word was found in the password. */
  aligned: boolean;
  words: ScoredWord[];
  difficulty: Difficulty;
  typing: TypingProfile;
  memorability: Memorability;
}

/** How many swaps the cold aligner tries per word, for words of up to ten letters. */
export const MAX_TWISTS_PER_WORD = 3;
/** Fewer for long words: enumerating spellings grows combinatorially with length (a 34-letter word with three swaps took seconds). */
export const twistsToTry = (length: number) => (length <= 10 ? MAX_TWISTS_PER_WORD : length <= 16 ? 2 : 1);

/** The most characters one built-in swap takes off a word ("four" -> "4"). */
const mostASwapShortens = () => derived('score.mostASwapShortens', () => Math.max(...builtInMappings().map((m) => m.from.length - m.to.length)));

/** Base forms a hint word can take in a password, longest first, each with its kind. */
function formsOf(word: string): { base: string; form: WordForm }[] {
  if (/^[0-9]+$/.test(word)) {
    // Long numbers keep their leading digits ("2026" -> "20").
    return Array.from({ length: word.length }, (_, i) => ({ base: word.slice(0, word.length - i), form: 'number' as const }));
  }
  const out = new Map<string, WordForm>([[word, 'word']]);
  // As fitting shortens a word: drop vowels, then trim interior letters down to two, which is the word's two-letter form.
  for (let t = dropVowels(word); ; t = trimInterior(t)) {
    if (t !== word) out.set(t, 'short');
    if (t.length <= 2) break;
  }
  // The deliberate swap, when the word has one, reads before a shortened form of the same text.
  const eased = easedText(word);
  if (eased !== word) out.set(eased, 'eased');
  return [...out].map(([base, form]) => ({ base, form })).sort((a, b) => b.base.length - a.base.length);
}

const startsWithFold = (text: string, prefix: string) => text.slice(0, prefix.length).toLowerCase() === prefix.toLowerCase();

/**
 * Padding may repeat a digit or symbol a swap put inside a word ("$t33l" ->
 * "$t33333l"). How much of `rest` a spelling covers when each of its
 * non-letter characters may run on, or undefined when it does not fit or
 * nothing ran on. A spelling is a hint word's (lower-case letters and digits)
 * or one the built-in table makes of it, so plain ASCII; a letter matches in
 * either case.
 */
function expandedLength(rest: string, spelling: string): number | undefined {
  let at = 0;
  for (let i = 0; i < spelling.length; i++) {
    const c = spelling[i]!;
    const typed = rest[at++];
    if (typed !== c.toLowerCase() && typed !== c.toUpperCase()) return undefined;
    // A digit or symbol the spelling has twice running is one run: it runs on after the last of them.
    if (!/[a-zA-Z]/.test(c) && spelling[i + 1] !== c) while (rest[at] === c) at++;
  }
  return at > spelling.length ? at : undefined;
}

/** A twisted spelling, and how many of its characters from the start are the plain word's too. */
interface Twisted {
  text: string;
  twists: number;
  shared: number;
}

/**
 * The twisted spellings of a list by their first character, in the list's
 * order (the list starts with the plain word). A long word has thousands,
 * and it is looked for at every place in the password: only the ones that
 * start as the text there does are gone through.
 */
const twistedByFirst = memo((spellings: readonly Spelling[]) => {
  const base = spellings[0]!.text;
  const byFirst = new Map<string, Twisted[]>();
  for (const { text, twists } of spellings) {
    if (twists === 0) continue;
    let shared = 0;
    while (shared < text.length && text[shared] === base[shared]) shared++;
    const group = byFirst.get(text[0]!);
    if (group) group.push({ text, twists, shared });
    else byFirst.set(text[0]!, [{ text, twists, shared }]);
  }
  return byFirst;
});

/**
 * Whether a twisted spelling of `base` could be at the start of `rest`, from
 * how far the plain word is there. A spelling is the plain word up to its
 * first swap, so it is read as the plain word is up to there: when the plain
 * word has already stopped matching before the swap, or the text does not go
 * on as the swap does, the spelling is not there, and comparing the whole of
 * it is saved. Never false for a spelling startsWithFold or expandedLength
 * finds: `base` is lowercase letters and digits, as a hint's words are.
 */
function mayBeAt(rest: string, base: string): (spelling: Twisted) => boolean {
  // Read one for one, case aside: how many characters of the plain word are there.
  let plain = 0;
  while (plain < base.length && rest.charAt(plain).toLowerCase() === base[plain]) plain++;
  // Read as expandedLength reads: where in `rest` each character of the plain word is looked for, as far as it is found.
  const at = [0];
  for (let i = 0; i < base.length; i++) {
    const c = base[i]!;
    const typed = rest[at[i]!];
    if (typed !== c.toLowerCase() && typed !== c.toUpperCase()) break;
    let next = at[i]! + 1;
    if (!/[a-zA-Z]/.test(c) && base[i + 1] !== c) while (rest[next] === c) next++;
    at.push(next);
  }
  return ({ text, shared }) => {
    const swapped = text[shared]; // none when the spelling is the start of the plain word and no more
    if (shared <= plain && (swapped === undefined || rest.charAt(shared).toLowerCase() === swapped)) return true;
    if (shared >= at.length) return false;
    // After a digit the run may end differently than in the plain word: left to the comparison.
    if (swapped === undefined || (shared > 0 && !/[a-zA-Z]/.test(base[shared - 1]!))) return true;
    const typed = rest[at[shared]!];
    return typed === swapped.toLowerCase() || typed === swapped.toUpperCase();
  };
}

/** The most single-character edits a word of this many letters may be found through: the swaps tried for its length, and never more than a third of its letters (so a word typed as its initial is not "found" whole with half its letters changed). */
export const editsToTry = (length: number) => Math.min(twistsToTry(length), Math.floor(length / 3));

/**
 * The prefix of `rest` that `base` reaches with the fewest single-character
 * edits (a letter changed, added or removed), up to `max`. The match starts
 * on a letter or digit at the first character of `rest` (a symbol in front
 * of the word is the caller's to skip, and the table has the swaps that put
 * one at the start of a word); on ties the longest prefix ending in a letter
 * or digit wins, so a separator after the word is not swallowed as an edit.
 * Case is ignored. Undefined when none is within `max`.
 */
export function editMatch(rest: string, base: string, max: number): { length: number; edits: number } | undefined {
  if (max <= 0 || !base || !/^[a-z0-9]/i.test(rest)) return undefined;
  const b = base.toLowerCase();
  const r = rest.slice(0, base.length + max).toLowerCase();
  // Too little text left to be the word within that many edits: each character short is one.
  if (b.length - r.length > max) return undefined;
  // row[j] = edits turning b[0..i) into r[0..j). With no base consumed, only the empty prefix is reachable.
  let row = Array.from({ length: r.length + 1 }, (_, j) => (j === 0 ? 0 : Number.POSITIVE_INFINITY));
  for (let i = 1; i <= b.length; i++) {
    const next = new Array<number>(r.length + 1);
    next[0] = i;
    for (let j = 1; j <= r.length; j++) {
      next[j] = Math.min(row[j]! + 1, next[j - 1]! + 1, row[j - 1]! + (b[i - 1] === r[j - 1] ? 0 : 1));
    }
    row = next;
  }
  let best: { length: number; edits: number; clean: boolean } | undefined;
  for (let j = 1; j <= r.length; j++) {
    const edits = row[j]!;
    if (edits > max) continue;
    const clean = /[a-z0-9]/.test(r[j - 1]!);
    if (!best || edits < best.edits || (edits === best.edits && (clean && !best.clean || (clean === best.clean && j > best.length)))) best = { length: j, edits, clean };
  }
  return best && { length: best.length, edits: best.edits };
}

/**
 * The longest way `word` could appear at the start of `rest`; fewest random
 * twists on ties, then the deliberate swap's spelling as the base: the
 * generator only ever twists on top of it, and reading it as a random swap
 * of the plain word would overstate the bits. Swapped spellings come from
 * the built-in table; a whole word not found that way is looked for within
 * a few edits, so a custom swap reads as the word, one step away. With
 * `plainEdges`, only a reading that starts and ends on a letter or digit:
 * one that leaves a symbol at its edge to be the separator.
 */
function bestMatch(rest: string, word: string, forms: ReturnType<typeof formsOf>, plainEdges = false): ScoredWord | undefined {
  let best: ScoredWord | undefined;
  /** A reading of the first `length` characters of `rest`, where one was found: kept when it beats the best so far. */
  const consider = (form: WordForm, base: string, length: number | undefined, twists: number) => {
    if (length === undefined) return;
    const c: ScoredWord = { word, form, base, text: rest.slice(0, length), twists };
    if (plainEdges && !/^[A-Za-z0-9](?:.*[A-Za-z0-9])?$/s.test(c.text)) return;
    if (
      !best ||
      c.text.length > best.text.length ||
      (c.text.length === best.text.length && (c.twists < best.twists || (c.twists === best.twists && c.form === 'eased' && best.form !== 'eased')))
    ) {
      best = c;
    }
  };
  /** The word, or its deliberate swap, is there untwisted: nothing beats that. */
  const untwisted = () => best?.form === 'word' || best?.form === 'eased';
  for (const { base, form } of forms) {
    // Padding may have repeated a digit or symbol the word itself contains ("st33l" typed as "st33333l"): the longer run is the same word.
    consider(form, base, startsWithFold(rest, base) ? base.length : expandedLength(rest, base), 0);
  }
  const initial = word[0]!.toUpperCase();
  if (/[A-Z]/.test(initial) && rest[0] === initial) consider('initial', initial, 1, 0);
  // Only look for twisted spellings when it is not: enumerating spellings costs more.
  if (untwisted()) return best;
  // A spelling is plain ASCII, so it can only be there when it starts as `rest` does.
  const first = rest.charAt(0).toLowerCase();
  for (const { base, form } of forms) {
    const twists = twistsToTry(base.length);
    // Nor when it is longer than what is left, as every spelling of a form this long is: its swaps cannot shorten it enough.
    if (form === 'number' || base.length - twists * mostASwapShortens() > rest.length) continue;
    const twisted = twistedByFirst(spellingsOf(base, builtInMappings(), twists)).get(first);
    if (!twisted) continue;
    const mayBeThere = mayBeAt(rest, base);
    for (const s of twisted) {
      if (!mayBeThere(s)) continue;
      if (startsWithFold(rest, s.text)) consider(form, base, s.text.length, s.twists);
      // Padding may have repeated a digit or symbol of this spelling; the longer run is the same word.
      consider(form, base, expandedLength(rest, s.text), s.twists);
    }
  }
  if (untwisted()) return best;
  // Any other spelling within a few edits of the whole word (or its deliberate spelling): each edit one step away.
  for (const { base, form } of forms) {
    if (form !== 'word' && form !== 'eased') continue;
    const m = editMatch(rest, base, editsToTry(base.length));
    if (m) consider(form, base, m.length, m.edits);
  }
  return best;
}

/**
 * Walk the hint words through the password. A word is looked for where the
 * last one ended and, failing that, further along the run of symbols that
 * follows (a separator, closing marks, the symbol of a length tag like
 * "%50"). Symbols are never skipped blindly: a twist can put one at the
 * start of a word ("apples" -> "@pples"). But a symbol at the edge of a
 * match may be a separator that a swap could also make ("#" in
 * "35#High#mops", or after the initial in "T#wyse"), so such a word is also
 * read without it, past the symbols or stopping short of them, and the
 * reading kept is the one that finds the most hint words, then reads the
 * most letters and digits, then needs the fewest swaps; on a tie, the
 * longest match in place.
 */
function align(password: string, words: readonly string[]): { scored: ScoredWord[]; leftover: string } {
  /** One step a word: the match and where it starts, or no match for a dropped word. */
  interface Step {
    match?: ScoredWord;
    start: number;
  }
  interface Path {
    steps: Step[];
    dropped: number;
    /** Letters and digits of the password the matches read. */
    covered: number;
    twists: number;
  }
  const isSymbolAt = (i: number) => i < password.length && /[^A-Za-z0-9]/.test(password[i]!);
  const alnum = (text: string) => text.replace(/[^A-Za-z0-9]/g, '').length;
  // Each word's forms, worked out once: a word is looked for at every place the words before it may end.
  const formsBy = new Map<string, ReturnType<typeof formsOf>>();
  for (const word of words) if (!formsBy.has(word)) formsBy.set(word, formsOf(word));
  // And a word the hint has many times is looked for at the same places each time: what is found there is kept.
  const found = new Map<string, ScoredWord | undefined>();
  const matchAt = (start: number, word: string, plainEdges = false) => {
    const key = `${plainEdges ? 1 : 0}:${start}:${word}`;
    if (!found.has(key)) found.set(key, bestMatch(password.slice(start), word, formsBy.get(word)!, plainEdges));
    return found.get(key);
  };
  // The best way to read words i onward from pos; at most three ways a word, so memoised by (i, pos) it stays small.
  const memo = new Map<string, Path>();
  const walk = (i: number, pos: number): Path => {
    if (i === words.length) return { steps: [], dropped: 0, covered: 0, twists: 0 };
    const key = `${i}:${pos}`;
    const hit = memo.get(key);
    if (hit) return hit;
    const word = words[i]!;
    /** The word read at `from`, or failing that further along the run of symbols there. */
    const readFrom = (from: number): Step => {
      for (let start = from; ; start++) {
        const match = matchAt(start, word);
        if (match || !isSymbolAt(start)) return { match, start };
      }
    };
    const first = readFrom(pos);
    const options = [first];
    const symbolAtEdge = (step: Step) => !!step.match && /^[^A-Za-z0-9]|[^A-Za-z0-9]$/.test(step.match.text);
    /** A match with a symbol at its edge: the word may also be read in place without it ("T", not "T#"). */
    const withPlain = (step: Step) => {
      const plain = symbolAtEdge(step) ? matchAt(step.start, word, true) : undefined;
      if (plain) options.push({ match: plain, start: step.start });
    };
    if (symbolAtEdge(first)) {
      withPlain(first);
      // ...or, when it starts on one, past that run of symbols ("High", not "#H"), and that too without a symbol at
      // its edge: in "E$S$S" the "$" between the initials is the separator, never an "s" of "sweets" swapped (item 7).
      const past = first.start === pos && isSymbolAt(pos) ? readFrom(pos + 1) : undefined;
      if (past?.match) {
        options.push(past);
        withPlain(past);
      }
    }
    let best: Path | undefined;
    for (const option of options) {
      const rest = walk(i + 1, option.match ? option.start + option.match.text.length : pos);
      const path: Path = {
        steps: [option, ...rest.steps],
        dropped: rest.dropped + (option.match ? 0 : 1),
        covered: rest.covered + alnum(option.match?.text ?? ''),
        twists: rest.twists + (option.match?.twists ?? 0),
      };
      // Fewest words dropped, then the most letters and digits read, then fewest swaps; on a tie the longest match in place, which comes first.
      const order = best ? path.dropped - best.dropped || best.covered - path.covered || path.twists - best.twists : -1;
      if (order < 0) best = path;
    }
    memo.set(key, best!);
    return best!;
  };
  // The password's text that no hint word accounts for: each matched run is blanked out (by code unit) as it is read.
  let leftover = password;
  const scored = walk(0, 0).steps.map(({ match, start }, i): ScoredWord => {
    if (!match) return { word: words[i]!, form: 'dropped', base: '', text: '', twists: 0 };
    leftover = leftover.slice(0, start) + ' '.repeat(match.text.length) + leftover.slice(start + match.text.length);
    return { ...match };
  });
  return { scored, leftover };
}

const setOf = memo((pool: readonly string[]) => new Set(pool));

/** The slots a word list fills, in the grammar's order (grammar.json's pools). */
const poolSlots = () => derived('score.poolSlots', (c) => Object.keys(c.language.grammar.pools) as Exclude<Slot, 'num' | 'and'>[]);

/** The tool's full word lists that hold a word, by part of speech. */
const listSlots = (word: string) => poolSlots().filter((slot) => isListWord(slot, word));

/** Parts of speech a hint word could fill, from the full word lists. */
function slotsFor(word: string): Slot[] {
  // A number of more digits than the tool ever draws is not the tool's: it fills no slot, so the hint is none of the
  // tool's sentences, and no pool of every number that long is built to look for it.
  const { maxDigits, joiner } = grammar();
  if (/^[0-9]+$/.test(word)) return word.length <= maxDigits ? ['num'] : [];
  if (word === joiner) return ['and'];
  if (isMadeUpNoun(word)) return ['noun'];
  return listSlots(word);
}

interface Match {
  template: Slot[];
  comfort: Comfort;
  sizes: number[];
  bits: number;
}

/**
 * The pools a sentence could have come from: words ranked as written, or as
 * typed with their deliberate swaps (the "Ease awkward words" setting). The
 * password cannot say which for sure (a random swap can land on a word's
 * deliberate spelling), so both are tried and the lower figure kept, which
 * is never above the pools the sentence was really drawn from.
 */
const EASE_FAMILIES = [false, true] as const;

/** The sentence template (and comfort level) this hint fits with the fewest bits, if any. */
function matchTemplate(words: readonly string[], scored: readonly ScoredWord[]): Match | undefined {
  const options = words.map(slotsFor);
  if (options.some((o) => o.length === 0)) return undefined;
  let best: Match | undefined;
  // A hint with a number fits only shapes with a number placed, and one without only the bare templates: a number fills no other slot.
  for (const { slots, placements } of shapes()) {
    if (slots.length !== words.length || !slots.every((slot, i) => options[i]!.includes(slot))) continue;
    for (const eased of EASE_FAMILIES) {
      const match = measureMatch(words, scored, slots, placements, eased);
      if (match && (!best || match.bits < best.bits)) best = match;
    }
  }
  return best;
}

function measureMatch(words: readonly string[], scored: readonly ScoredWord[], slots: readonly Slot[], placements: number, eased: boolean): Match | undefined {
  // The pool word i was drawn from at a comfort level; a number's holds the numbers of as many digits.
  const poolOf = (i: number, comfort: Comfort) => pools(comfort, slots[i] === 'num' ? words[i]!.length : 1, eased)[slots[i]!];
  // The most restrictive comfort level whose pools contain every word.
  const levels = comforts();
  let level = 0;
  for (let i = 0; i < words.length; i++) {
    const word = words[i]!;
    if (slots[i] === 'and' || isMadeUpNoun(word)) continue;
    const found = levels.findIndex((c, j) => j >= level && setOf(poolOf(i, c)).has(word));
    if (found < 0) return undefined;
    level = found;
  }
  const comfort = levels[level]!;
  const sizes = words.map((word, i) => {
    if (slots[i] === 'and') return 1;
    if (isMadeUpNoun(word)) return madeUpNouns().length;
    const pool = poolOf(i, comfort);
    const form = scored[i];
    if (form?.form === 'dropped') return 1; // not in the password: adds nothing
    if (form?.form === 'initial') return initialsOf(pool).length;
    if (form?.form === 'short' && form.base === twoLetter(word)) return twoLettersOf(pool).length;
    return pool.length;
  });
  const bits = sizes.reduce((sum, n) => sum + Math.log2(n), 0) + Math.log2(placements);
  return { template: [...slots], comfort, sizes, bits };
}

/** Badge colour bands (scoring.json): strength in bits (green from 50, yellow from 40, red below) and memorability out of 100. */
export const bands = () => catalog().shared.scoring.bands;

/** The smallest of the tool's lists containing a word, or undefined. */
function smallestPoolFor(word: string): readonly string[] | undefined {
  const candidates = listSlots(word).map((slot) => pools('relaxed', 1)[slot]);
  if (isMadeUpNoun(word)) candidates.push(madeUpNouns());
  return candidates.sort((a, b) => a.length - b.length)[0];
}

/**
 * Bits for one aligned word scored from its text alone, the same for every
 * password whatever its origin: a number by its digits (a memorable run is
 * one pick), a word on the tool's lists as one pick from the smallest list
 * holding it (its initials list when typed as an initial), any other word as
 * English-like text (never less than one letter's pick, a repeated letter
 * counted once), an initial of it as one letter, a dropped word nothing.
 */
export function wordBitsFromText(w: ScoredWord): number {
  if (w.form === 'dropped') return 0;
  if (/^[0-9]+$/.test(w.word)) return isMemorableDigits(w.word) ? Math.log2(strengthFigures().memorableDigitsChoices) : w.word.length * Math.log2(10);
  const pool = smallestPoolFor(w.word);
  if (w.form === 'initial') return Math.log2(pool ? initialsOf(pool).length : 26);
  if (pool) return Math.log2(pool.length);
  // English-like text; a word of one or two letters is at least one pick of a letter, as an initial is.
  return Math.max(Math.log2(26), collapseRuns(w.word).length * strengthFigures().bitsPerLetter);
}

const choose = (n: number, k: number) => {
  let out = 1;
  for (let i = 1; i <= k; i++) out = (out * (n - k + i)) / i;
  return out;
};

/** A short id for a mapping list, so caches can key on which list was used. */
let listIds = 0;
const listId = memo((_mappings: readonly Mapping[]) => ++listIds);

/** Scores kept by text, for each catalogue: a score reads the catalogue's word lists. */
const cache = () => derived('score.cold', () => new Capped<ColdScore>(400));

/**
 * Score a password from its text and hint alone. Deterministic: the same
 * inputs always give the same result. `mappings` (the session's swap list)
 * changes only the bits; see the note at the top of this file for what the
 * figures mean and what they leave out.
 */
export function scoreCold(password: string, hint: string, mappings: readonly Mapping[] = builtInMappings()): ColdScore {
  return cache().take(`${listId(mappings)}\u0000${password}\u0000${hint}`, () => {
    const words = normalizeSentence(hint);
    const { scored, leftover } = align(password, words);
    const match = matchTemplate(words, scored);
    if (match) {
      scored.forEach((s, i) => {
        s.slot = match.template[i]!;
        s.poolSize = match.sizes[i]!;
      });
    }

    // Twists: how many distinct ways the ones found could have landed.
    const twistCount = scored.reduce((n, s) => n + s.twists, 0);
    let twistOptions = 1;
    if (twistCount > 0) {
      const bases = scored.map((s) => s.base);
      const twistable = (s: ScoredWord) => s.form === 'word' || s.form === 'eased' || s.form === 'short';
      // The word with the opening capital kept its first letter through the swaps, wherever it is.
      const capitalAt = scored.findIndex((s) => twistable(s) && /^[A-Z][a-z]/.test(s.text));
      twistOptions = twistOutcomes(bases, {
        count: twistCount,
        mappings,
        skip: (i) => !twistable(scored[i]!),
        capitalAt,
        minDelta: -Infinity,
        maxDelta: Infinity,
      }, twistCount);
    }
    const twistBits = Math.log2(Math.max(1, twistOptions));

    // Which words became random initials is a choice too, for every sentence: fitting draws them, from the tool's
    // sentences as from the user's own. A made-up noun in one of the tool's sentences is never one.
    const small = smallWords();
    const eligible = words.filter((w) => !/^[0-9]+$/.test(w) && !small.has(w) && !(match && isMadeUpNoun(w)));
    const chosen = scored.filter((s) => s.form === 'initial' && eligible.includes(s.word)).length;
    const initialBits = Math.log2(choose(eligible.length, chosen)); // no initials is one way: no bits

    // One rule for every password: the exact template figure when the hint is one of the tool's sentences, else each word from its text.
    const sentenceBits = match ? match.bits : scored.reduce((sum, w) => sum + wordBitsFromText(w), 0);
    // Letters and digits the hint does not account for are still part of the password: scored as text.
    const leftoverBits = normalizeSentence(inferredHint(leftover, mappings)).reduce((sum, w) => sum + wordBitsFromText({ word: w, form: 'word', base: w, text: w, twists: 0 }), 0);
    // A deliberate swap is a fixed function of its word: no bits, and no memory load, since the word brings it with it.
    const easedCount = scored.filter((s) => s.form === 'eased').length;
    // A hint can only help an attacker: the figure with it is never above the password's own text reading.
    const own = inferredHint(password, mappings);
    const uncapped = sentenceBits + twistBits + initialBits + leftoverBits;
    const textBits = normalizeSentence(own).join(' ') === words.join(' ') ? uncapped : scoreCold(password, own, mappings).bits;
    return {
      bits: Math.min(uncapped, textBits),
      textBits,
      capped: uncapped > textBits,
      leftoverBits,
      sentenceBits,
      twistBits,
      initialBits,
      twistCount,
      twistOptions,
      easedCount,
      template: match?.template,
      comfort: match?.comfort,
      aligned: scored.every((s) => s.form !== 'dropped'),
      words: scored,
      difficulty: scoreDifficulty(password, words.length + twistCount),
      typing: typingProfile(password),
      memorability: memorabilityOf(password, scored),
    };
  });
}

/** The mapping table read backwards: a spelling fragment and the letters it may stand for, with the non-letter characters a twist can put into a word. */
interface Reverse {
  swaps: readonly { twisted: string; plain: string }[];
  chars: Set<string>;
}
const reverseOf = memo((mappings: readonly Mapping[]): Reverse => ({
  // Each swap once, where the list first has it.
  swaps: [...new Map(mappings.filter((m) => m.to).map((m) => [`${m.to}>${m.from}`, { twisted: m.to, plain: m.from }])).values()],
  chars: new Set(mappings.flatMap((m) => [...m.to].filter((c) => !/[A-Za-z0-9]/.test(c)))),
}));

/** A word on one of the tool's word lists; not a made-up noun, which almost any short letter string could be read as. */
const onLists = (text: string) => /^[a-z]+$/.test(text) && listSlots(text).length > 0;

/** What a run of the password could be a twisted spelling of: a word on the lists, or failing that plain letters. */
interface Recovered {
  list?: string;
  letters?: string;
}
const recoverCache = () => derived('score.recovered', () => new Capped<Recovered>(5000));
const RECOVER_FRONTIER_LIMIT = 2000;

/**
 * Undo the fewest swaps from the mapping table (up to the number the aligner
 * tries for a word this long) that turn `token` (lower case) into a word on
 * the tool's lists, and separately into plain letters ("no0n" -> "noon" even
 * though "noon" is on no list). The token itself when it is a list word.
 */
function recover(token: string, mappings: readonly Mapping[]): Recovered {
  if (!token || token.length > 24) return {};
  if (onLists(token)) return { list: token, letters: token };
  return recoverCache().take(`${listId(mappings)}:${token}`, () => {
    const { swaps } = reverseOf(mappings);
    let frontier = new Set([token]);
    const seen = new Set(frontier);
    const found: Recovered = /^[a-z]+$/.test(token) ? { letters: token } : {};
    const max = twistsToTry(token.length);
    for (let depth = 1; depth <= max && !found.list; depth++) {
      const next = new Set<string>();
      const lists: string[] = [];
      const letters: string[] = [];
      for (const t of frontier) {
        // Digits and symbols are undone first; a misspelling only once the spelling is all letters.
        const plainLetters = /^[a-z]+$/.test(t);
        for (let i = 0; i < t.length; i++) {
          for (const { twisted, plain } of swaps) {
            if (!t.startsWith(twisted, i) || (!plainLetters && /^[a-z]+$/.test(twisted))) continue;
            const cand = t.slice(0, i) + plain + t.slice(i + twisted.length);
            if (seen.has(cand)) continue;
            seen.add(cand);
            if (onLists(cand)) lists.push(cand);
            else {
              if (/^[a-z]+$/.test(cand)) letters.push(cand);
              if (next.size < RECOVER_FRONTIER_LIMIT) next.add(cand);
            }
          }
        }
      }
      if (lists.length) found.list = lists.sort()[0];
      if (!found.letters && letters.length) found.letters = letters.sort()[0];
      frontier = next;
    }
    return found;
  });
}

/** Pieces of a run between its non-letters that are list words of three or more letters, with the fewest swaps undone. */
const listPieces = (run: string, mappings: readonly Mapping[]) =>
  run
    .split(/[^A-Za-z]+/)
    .filter((piece) => piece.length >= 3 && recover(piece.toLowerCase(), mappings).list !== undefined).length;

/** The hint words one run of the password (letters, digits and twist symbols; no capital after a lower-case letter) stands for; see inferredHint. */
function readRun(run: string, mappings: readonly Mapping[]): string[] {
  if (/^[0-9]+$/.test(run)) return [run]; // a number is a number, never a swapped word ("4" is not "for")
  // Digits against a list word are a number ("cat1", "Blue42"), not a swap in a longer word ("cati").
  const edges = /^([0-9]*)(.*?)([0-9]*)$/.exec(run)! as unknown as [string, string, string, string];
  if ((edges[1] || edges[3]) && onLists(edges[2].toLowerCase())) return [edges[1], edges[2].toLowerCase(), edges[3]].filter(Boolean);
  const whole = recover(run.toLowerCase(), mappings);
  if (whole.list) return [whole.list];
  // Marks around the word, not swaps in it: symbols at the end ("boats!", "sweets!!") and two or more at the start ("!!Sally"). A single opening symbol may be a swap ("$alad").
  const bare = run.replace(/[^A-Za-z0-9]+$/, '').replace(/^[^A-Za-z0-9]{2,}/, '');
  if (!bare) return [];
  const bareWhole = bare === run ? whole : recover(bare.toLowerCase(), mappings);
  if (bareWhole.list) return [bareWhole.list];
  // A number may sit against a word ("Blue42", "7boats"): leading and trailing digits are their own words.
  const [, lead, core, trail] = /^([0-9]*)(.*?)([0-9]*)$/.exec(bare)! as unknown as [string, string, string, string];
  const around = (words: string[]) => [...(lead ? [lead] : []), ...words, ...(trail ? [trail] : [])];
  if (!core) return around([]);
  const c = core === bare ? bareWhole : recover(core.toLowerCase(), mappings);
  if (c.list) return around([c.list]);
  // A word on no list with swaps in it is undone to plain letters and scored as text ("no0n" -> "noon", "T!ger" -> "tiger"); a single
  // swapped digit may open it ("0ttrs"), but a digit after it is a number ("cat1"). Not when the symbols read better as separators
  // between list words ("Sally!eats!sweets").
  if (bareWhole.letters && /[^A-Za-z]/.test(bare) && !trail && lead.length <= 1 && listPieces(bare, mappings) < 2) return [bareWhole.letters];
  if (c.letters && /[^A-Za-z]/.test(core) && listPieces(core, mappings) < 2) return around([c.letters]);
  // Plain text: a letter next to a digit ends a word, and anything that is not a letter or digit splits.
  const pieces = core
    .replace(/([A-Za-z])([0-9])/g, '$1 $2')
    .replace(/([0-9])([A-Za-z])/g, '$1 $2')
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean)
    .map((piece) => (/^[A-Za-z]+$/.test(piece) ? (recover(piece.toLowerCase(), mappings).list ?? piece) : piece));
  return around(pieces);
}

const inferredCache = () => derived('score.inferred', () => new Capped<string>(1000));

/**
 * The hint a password carries in its own text, read as this tool would have
 * written it. Each run of letters and digits is a word; a capital after a
 * lower-case letter starts a new word and a letter next to a digit ends one
 * ("BlueTiger42" -> "Blue Tiger 42"). A run that is a twisted spelling of a
 * word on the lists reads as that word ("Sm@rt" -> "smart", "hils" ->
 * "hills", "tu2rz" -> "tutors"), undoing the fewest swaps from the mapping
 * table, so the password's swaps are counted as the generator's hint would
 * count them; a run on no list still has its swaps undone to plain letters
 * ("no0n" -> "noon"). A run of digits is a number. A symbol a twist can
 * produce stays with its run, and reads as a mark around the word when
 * undoing it gives no list word ("sweets!!"); any other symbol or a space
 * separates words. Accents are
 * stripped the way normalizeSentence strips them, so "naïve" reads as
 * "naive".
 */
export function inferredHint(password: string, mappings: readonly Mapping[] = builtInMappings()): string {
  return inferredCache().take(`${listId(mappings)}:${password}`, () => {
    const { chars } = reverseOf(mappings);
    const plain = password.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    // Runs of letters, digits and twist symbols; anything else separates. A capital after a lower-case letter starts a
    // new run too: a swap never changes case, so "BlueTiger" is two words.
    return plain
      .replace(/([a-z])([A-Z])/g, '$1 $2')
      .replace(/[^A-Za-z0-9]/g, (c) => (chars.has(c) ? c : ' '))
      .split(' ')
      .filter(Boolean)
      .flatMap((run) => readRun(run, mappings))
      .join(' ')
      .toLowerCase();
  });
}

/**
 * The difficulty of a password that has no hint: its memory load is read
 * off its own text (inferredHint: one chunk a word, one a swap), so a
 * password typed into the tester is scored the same whether that natural
 * hint is typed in or not.
 */
export function difficultyAlone(password: string): Difficulty {
  return scoreCold(password, inferredHint(password)).difficulty;
}

export function clearScoreCaches(): void {
  cache().clear();
  recoverCache().clear();
  inferredCache().clear();
  clearEaseCache();
  clearSpellingCache();
}
