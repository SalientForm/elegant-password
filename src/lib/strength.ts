// Two strength figures that know nothing about this app, so a password
// scores the same wherever it appears and whatever was switched on when it
// was made:
//
// - Raw: brute force over the characters used, the figure every naive
//   meter gives. The attacker knows nothing.
// - Strength: an attacker who knows English and people's habits (where a
//   capital, a digit or a symbol usually goes) but has never heard of this
//   tool: no word lists, no sentence patterns, no swap table, no hint.
//
// In both, a character that repeats the one before it adds nothing. Strength
// also knows the habits an attacker tries early: a password that is exactly
// one of the most common passwords (common.ts) is the guesses it takes to
// reach it on that list; a block typed again and again ("Password1!" three
// times, "aA" twelve) counts once, plus how many times; and a walk along a
// keyboard row or the alphabet ("asdf", "lkjh", "abcd") is one pick. It
// knows English words have a vowel: a run of letters with none ("bvsd",
// "HJK") is consonants, not English text, and reads higher, unless it may
// be part of a word whose letter was swapped out ("dr1lls"). The app's own
// figure, for an attacker who knows it exactly, is the bits model in
// score.ts and the plan; it needs the session and stays there.

import { catalog, derived } from './catalog';
import { commonRank } from './common';
import { letterRows } from './keyboard';

/**
 * Strength's figures (scoring.json's strength): bitsPerLetter, the bits a
 * letter of English-like text counts as; memorableDigitsChoices, the picks
 * a memorable digit run (a repeat, a consecutive run, a well-known skip) is
 * one of; symbolChoices, the picks a distinct symbol is one of;
 * keyWalkChoices, the picks a walk along a keyboard row or the alphabet is
 * one of (about 26 starts, two directions, a few lengths, rows or the
 * alphabet); minKeyWalk, the shortest walk read as one (three adjacent
 * letters are common in English, "rst", "nop", four almost never); and
 * minConsonantWalk, the shortest in a run with no vowel, which is not
 * English, so the reason to wait for four does not apply.
 */
export const strengthFigures = () => catalog().shared.scoring.strength;

/** A character's class, for Raw's alphabet. */
export type CharClass = 'lower' | 'upper' | 'digit' | 'symbol' | 'other';

/** How many characters each class holds (the layout's typing.json): symbols are the printable marks and the space; "other" is about an alphabet. */
export const classSizes = (): Readonly<Record<CharClass, number>> => catalog().layout.typing.classSizes;

/**
 * What Strength takes from the language (language.json): the letters a word
 * all but always has one of (strengthVowels: "rhythm" and "fly" count y);
 * how many letters a run with no vowel is made of, each one pick from that
 * many; the symbols that often stand for a vowel (a → @, i → !, i → |;
 * every digit can too: o → 0, e → 3, "ate" → 8); the memorable digit sets;
 * and the lines a walk can run along: the keyboard's rows of letters
 * (keyboard.ts's letterRows) and the alphabet.
 */
const lexicon = () =>
  derived('strength.lexicon', ({ language: { language: l } }) => ({
    vowel: new RegExp(`[${l.strengthVowels}]`, 'i'),
    consonants: l.alphabet.length - l.strengthVowels.length,
    standIns: l.vowelStandIns,
    memorable: new Set(l.memorableDigitSets),
    walkLines: [...letterRows(), l.alphabet],
  }));

/** How many consonants a run with no vowel is made of: each letter of one is one pick from this many. */
export const consonantChoices = (): number => lexicon().consonants;

/** A run of digits anyone would remember: one digit repeated, consecutive digits up or down (123, 4321), or a well-known skip pattern. */
export function isMemorableDigits(digits: string): boolean {
  if (digits.length < 2) return true;
  if (/^(\d)\1*$/.test(digits) || lexicon().memorable.has(digits)) return true;
  const step = Number(digits[1]) - Number(digits[0]);
  if (Math.abs(step) !== 1) return false;
  for (let i = 1; i < digits.length; i++) if (Number(digits[i]) - Number(digits[i - 1]) !== step) return false;
  return true;
}

/** The text with each run of one repeated character cut to that character: "aaab!!" is "ab!". */
export const collapseRuns = (text: string) => text.replace(/(.)\1+/gsu, '$1');

export const classOf = (c: string): CharClass => (/[a-z]/.test(c) ? 'lower' : /[A-Z]/.test(c) ? 'upper' : /[0-9]/.test(c) ? 'digit' : /^[ -~]$/.test(c) ? 'symbol' : 'other');

/**
 * Brute force over the characters used: each character (a run of one
 * character counted once) is one pick from an alphabet made of the classes
 * present. Empty is 0.
 */
export function rawBits(password: string): number {
  const chars = [...collapseRuns(password)];
  if (chars.length === 0) return 0;
  const sizes = classSizes();
  const alphabet = [...new Set(chars.map(classOf))].reduce((n, k) => n + sizes[k], 0);
  return chars.length * Math.log2(alphabet);
}

/** One run of a password as Strength reads it. */
export interface StrengthPart {
  text: string;
  /** 'common': the whole password is on the common list; 'repeat': how many times the block before it was typed. */
  kind: 'letters' | 'digits' | 'symbol' | 'common' | 'repeat';
  bits: number;
}

/** The step from one letter to the next along a line (+1 or -1), or 0 when they are not neighbours on it. */
const stepAlong = (line: string, a: string, b: string) => {
  const d = line.indexOf(b) - line.indexOf(a);
  return line.includes(a) && line.includes(b) && Math.abs(d) === 1 ? d : 0;
};

/** How many letters of a run lie in keyboard or alphabet walks of `min` letters or more (the minKeyWalk unless given), and how many such walks there are. */
export function keyWalks(run: string, min = strengthFigures().minKeyWalk): { letters: number; walks: number } {
  const chars = [...run.toLowerCase()];
  const lines = lexicon().walkLines;
  let letters = 0;
  let walks = 0;
  let i = 0;
  while (i < chars.length - 1) {
    let best = 1;
    for (const line of lines) {
      const dir = stepAlong(line, chars[i]!, chars[i + 1]!);
      if (!dir) continue;
      let j = i + 1;
      while (j < chars.length - 1 && stepAlong(line, chars[j]!, chars[j + 1]!) === dir) j++;
      best = Math.max(best, j - i + 1);
    }
    if (best >= min) {
      letters += best;
      walks++;
      i += best;
    } else i++;
  }
  return { letters, walks };
}

/** Whether a block of this length typed this many times in a row reads as a repetition, not as text: three letters or more twice, or two letters three times ("banana" and "cocoa" stay words). */
const isRepetition = (length: number, times: number) => (length >= 3 && times >= 2) || (length === 2 && times >= 3);

/**
 * The text with each block typed again and again in a row cut to one copy,
 * and how many times each such block was typed: "Password1!Password1!x" is
 * "Password1!x" with one block typed twice. Runs of one character are
 * collapseRuns' business, so this starts from blocks of two.
 */
export function collapseBlocks(text: string): { text: string; repeats: { block: string; times: number }[] } {
  const chars = [...text];
  const repeats: { block: string; times: number }[] = [];
  let out = '';
  let i = 0;
  while (i < chars.length) {
    const found = repetitionAt(chars, i);
    if (found) {
      const block = chars.slice(i, i + found.length).join('');
      out += block;
      repeats.push({ block, times: found.times });
      i += found.length * found.times;
    } else out += chars[i++];
  }
  return { text: out, repeats };
}

/**
 * The block starting at `i` that is typed again and again and covers the
 * most text (of two that cover as much, the shorter: "ab" over "abab"), or
 * undefined when no block there reads as a repetition. One pass builds the
 * Z-array of the suffix (z[k]: how many characters from i + k on match
 * those from i on); a block of length L is then typed 1 + z[L] / L times
 * in a row, so every length is read off without comparing slices.
 */
function repetitionAt(chars: readonly string[], i: number): { length: number; times: number } | undefined {
  const m = chars.length - i;
  const z = new Int32Array(m);
  let l = 0;
  let r = 0;
  for (let k = 1; k < m; k++) {
    let zk = k < r ? Math.min(r - k, z[k - l]!) : 0;
    while (k + zk < m && chars[i + zk] === chars[i + k + zk]) zk++;
    z[k] = zk;
    if (k + zk > r) {
      l = k;
      r = k + zk;
    }
  }
  let found: { length: number; times: number } | undefined;
  for (let length = 2; 2 * length <= m; length++) {
    const times = 1 + Math.floor(z[length]! / length);
    if (isRepetition(length, times) && (!found || length * times > found.length * found.times)) found = { length, times };
  }
  return found;
}

/** The password cut into runs of letters (a capital after a lower-case letter starts a new run), runs of digits, and single other characters. */
function partsOf(password: string): { text: string; kind: StrengthPart['kind'] }[] {
  const out: { text: string; kind: StrengthPart['kind'] }[] = [];
  let last: { text: string; kind: StrengthPart['kind'] } | undefined;
  for (const c of password) {
    const kind: StrengthPart['kind'] = /\p{L}/u.test(c) ? 'letters' : /[0-9]/.test(c) ? 'digits' : 'symbol';
    const newWord = kind === 'letters' && last?.kind === 'letters' && /\p{Lu}/u.test(c) && /\p{Ll}/u.test(last.text.at(-1)!);
    if (last && last.kind === kind && kind !== 'symbol' && !newWord) last.text += c;
    else {
      last = { text: c, kind };
      out.push(last);
    }
  }
  return out;
}

/** A run of letters as English-like text: each keyboard or alphabet walk of minKeyWalk or more one pick, the other letters at the English rate, never less than one letter's pick. Case is the caller's. */
function englishBits(run: string): number {
  const f = strengthFigures();
  const { letters, walks } = keyWalks(run, f.minKeyWalk);
  const rest = [...run].length - letters;
  const textBits = rest > 0 || walks === 0 ? Math.max(Math.log2(26), rest * f.bitsPerLetter) : 0;
  return textBits + walks * Math.log2(f.keyWalkChoices);
}

/**
 * Whether a run of letters is not English: two or more Latin letters with no
 * vowel ("bvsd", "HJK", "ht"), unless it may be part of a longer word with a
 * letter swapped out (`inWord`, see strengthParts), as "dr" is in "dr1lls".
 */
export const isNotEnglish = (run: string, inWord = false) => !inWord && /^[a-z]{2,}$/i.test(run) && !lexicon().vowel.test(run);

/**
 * Bits for a run of letters. English-like text as englishBits, one more bit
 * when it has a capital. A run that is not English (isNotEnglish) is the
 * fewer of two readings, and never less than the English one: consonants,
 * each one pick of consonantChoices(), with each walk of minConsonantWalk
 * or more one pick; or an English word with one letter changed, its English
 * reading plus which letter and what it was.
 */
export function letterBits(run: string, inWord = false): number {
  const english = englishBits(run);
  let bits = english;
  if (isNotEnglish(run, inWord)) {
    const n = run.length;
    const f = strengthFigures();
    const { letters, walks } = keyWalks(run, f.minConsonantWalk);
    const consonants = (n - letters) * Math.log2(consonantChoices()) + walks * Math.log2(f.keyWalkChoices);
    const edited = english + Math.log2(n) + Math.log2(26);
    bits = Math.max(english, Math.min(consonants, edited));
  }
  return bits + (/\p{Lu}/u.test(run) ? 1 : 0);
}

/**
 * How a Strength figure is made up. A password on the common list is the
 * guesses it takes to reach it there (log2 of its place), nothing else.
 * Otherwise: a run of letters by letterBits (English-like text, or a run
 * with no vowel read as consonants, unless something beside it may be its
 * word's swapped-out letter); a run of digits by its digits (a
 * memorable run one pick, a single digit its own); each distinct symbol one
 * pick, however often it appears; and a block typed again and again once,
 * plus the number of times (log2). Repeated characters were already cut to
 * one.
 */
export function strengthParts(password: string): StrengthPart[] {
  const rank = commonRank(password);
  if (rank !== undefined) return [{ text: password, kind: 'common', bits: Math.log2(rank) }];
  const { text: once, repeats } = collapseBlocks(collapseRuns(password));
  const parts = partsOf(collapseRuns(once));
  const { standIns } = lexicon();
  const typed = new Map<string, number>();
  for (const { text, kind } of parts) if (kind === 'symbol') typed.set(text, (typed.get(text) ?? 0) + 1);
  // Whether the part at j, beside a run of letters, may be a letter of the run's word swapped out: a digit, a vowel
  // stand-in, or a symbol (never a space) typed once with a letter on its far side (k). A separator goes between every
  // two words, so a symbol typed more than once is taken for one.
  const swappedIn = (j: number, k: number) => {
    const part = parts[j];
    if (!part || part.kind === 'letters') return false;
    if (part.kind === 'digits' || standIns.includes(part.text)) return true;
    return part.text !== ' ' && typed.get(part.text) === 1 && parts[k]?.kind === 'letters';
  };
  const seenSymbols = new Set<string>();
  const f = strengthFigures();
  const read: StrengthPart[] = parts.map(({ text, kind }, i) => {
    if (kind === 'letters') return { text, kind, bits: letterBits(text, swappedIn(i - 1, i - 2) || swappedIn(i + 1, i + 2)) };
    // A memorable run of two digits or more is one pick; any other run its digits, a single digit its own.
    if (kind === 'digits') return { text, kind, bits: text.length > 1 && isMemorableDigits(text) ? Math.log2(f.memorableDigitsChoices) : text.length * Math.log2(classSizes().digit) };
    const first = !seenSymbols.has(text);
    seenSymbols.add(text);
    return { text, kind, bits: first ? Math.log2(f.symbolChoices) : 0 };
  });
  return [...read, ...repeats.map(({ block, times }) => ({ text: `${block} ×${times}`, kind: 'repeat' as const, bits: Math.log2(times) }))];
}

/** Strength: the figure for an attacker who knows English and the usual habits, not this tool. From the password alone. */
export function strengthBits(password: string): number {
  return strengthParts(password).reduce((sum, p) => sum + p.bits, 0);
}
