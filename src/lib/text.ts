// Word-level text helpers shared by fitting and the cold scorer, and
// the small wording helpers every module that writes a sentence uses (a
// count and its noun, a first letter up or down). They import nothing but
// the catalogue's accessor (the small words, the alphabet and the vowels
// are the language's), so the scorer never depends on the generator, and any
// module, either front end's included, can take a helper without drawing in
// more.

import { derived, limits } from './catalog';

/**
 * A text from the catalogue with its `{name}` placeholders filled in: a
 * figure the text names ("{oneHandShiftReach}") comes from elsewhere in the
 * catalogue. Until messages move into the catalogue with their formatter
 * (EP-M2.1 phase 7), the one place a label or hint takes a value.
 */
export const fill = (text: string, params: Readonly<Record<string, string | number>>) => text.replace(/\{(\w+)\}/g, (all, name: string) => (name in params ? String(params[name]) : all));

/**
 * Why a sentence is too long, or undefined when it is not: the one check
 * and wording for the engine and for `tep g`, so a sentence that reaches
 * the engine by any route is capped the same way. Lengths count UTF-16
 * code units, as the web app's fields and the CLI already do.
 */
export function sentenceLengthProblem(sentence: string): string | undefined {
  const most = limits().maxHintLength;
  return sentence.length > most ? `The sentence is ${sentence.length} characters; ${most} is the most this tool takes. Use a shorter sentence.` : undefined;
}

/** Why a sentence of the user's own cannot be used, or undefined when it can: the one wording for `tep g` and the package. */
export function sentenceProblem(sentence: string): string | undefined {
  if (!sentence.trim()) return 'Type a sentence, such as "Sally eats sweets on Sundays".';
  const tooLong = sentenceLengthProblem(sentence);
  if (tooLong) return tooLong;
  if (!normalizeSentence(sentence).length) return 'It has no words made of the letters a-z or digits, which are what the keyboard model types (accents are fine), such as "Sally eats sweets on Sundays".';
  return undefined;
}

/** The language's small words (language.json): these become capital initials and are the first to be dropped. */
export const smallWords = (): ReadonlySet<string> => derived('text.smallWords', (c) => new Set(c.language.language.smallWords));

/** Letters written into a regular expression's character class: each escaped where the class would read it as syntax. */
const inClass = (letters: string) => letters.replace(/[\\\]^-]/g, '\\$&');

/**
 * What a word is made of, as regular expressions: a run of anything else
 * (`between`, which splits words apart) and a text of nothing else (`only`).
 * A word is the language's letters (language.json's alphabet) and digits.
 */
const wordChars = () =>
  derived('text.wordChars', (c) => {
    const kept = `${inClass(c.language.language.alphabet)}0-9`;
    return { between: new RegExp(`[^${kept}]+`), only: new RegExp(`^[${kept}]+$`) };
  });

/** Lowercase words of the language's letters and 0-9: accents stripped, apostrophes removed, everything else is a separator. */
export function normalizeSentence(sentence: string): string[] {
  return sentence
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/['’]/g, '')
    .split(wordChars().between)
    .filter(Boolean);
}

/**
 * Where each of normalizeSentence's words sits in the sentence as written:
 * [start, end) per word, in the same order, so a word can be replaced in
 * place ("dog's" whole, accents and all). An apostrophe or an accent on its
 * own is part of the word around it; any other character ends the word.
 */
export function wordSpans(sentence: string): [number, number][] {
  const spans: [number, number][] = [];
  let start = -1;
  let end = -1;
  const { only } = wordChars();
  for (let i = 0; i < sentence.length; i++) {
    const c = sentence[i]!.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    if (c === '' || c === "'" || c === '’') continue;
    if (only.test(c)) {
      if (start < 0) start = i;
      end = i + 1;
    } else if (start >= 0) {
      spans.push([start, end]);
      start = -1;
    }
  }
  if (start >= 0) spans.push([start, end]);
  return spans;
}

/** Any of the language's vowels (language.json), everywhere in a text. */
export const vowelsPattern = (): RegExp => derived('text.vowels', (c) => new RegExp(`[${inClass(c.language.language.vowels)}]`, 'g'));

/** "sweets" -> "swts": keep the first letter, drop the vowels after it. */
export function dropVowels(word: string): string {
  const short = word[0] + word.slice(1).replace(vowelsPattern(), '');
  return short.length >= 2 && short !== word ? short : word;
}

/** "jptr" -> "jpr", "lds" -> "ls": drop the second-to-last letter, keeping the first and last. */
export function trimInterior(word: string): string {
  return word.length > 2 ? word.slice(0, -2) + word.slice(-1) : word;
}

/** Count of letters a-z or A-Z. */
export const letterCount = (text: string) => text.replace(/[^a-zA-Z]/g, '').length;

/** A count and the noun that agrees with it: "1 digit", "3 digits", "2 fixes" (with `many`). */
export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** The text with its first character in upper case: the start of a sentence. */
export const capitalise = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** The text with its first character in lower case: a sentence carried into another. */
export const lowerFirst = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);

/** Join choices in a sentence, preserving the product's conjunction and punctuation. */
export function wordList(items: readonly string[], conjunction: 'and' | 'or' = 'or'): string {
  if (items.length < 2) return items[0] ?? '';
  return `${items.slice(0, -1).join(', ')} ${conjunction} ${items.at(-1)}`;
}
