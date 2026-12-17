// The language hooks (src/catalog/README.md, "Language hooks"): the English assumptions that are
// algorithms, not data. Data the catalogue can carry it does (the alphabet,
// the vowels, the small words); what is left is code behind a named hook,
// one object per set of hooks, picked by the language's `hooks` id
// (language.json). Today there is one, `en`. A new language either reuses
// `en`'s hooks with its own data, or adds a hook object here and its id to
// the catalogue's schema (LANGUAGE_HOOKS), so a language can never name
// hooks the code does not have.
//
// The other hook, the rules-text reader's control flow, is kept beside its
// code in ruleText.ts (READERS), by the same ids: the reader's types reach
// the sentence code that imports these hooks, and imports never go round
// in a circle. Its vocabulary is the catalogue's (rule-text.json).

import type { LANGUAGE_HOOKS } from '../catalog/schema';
import { catalog } from './catalog';
import { vowelsPattern } from './text';

/** What a language's algorithms do that its data cannot say. */
export interface LanguageHooks {
  /**
   * A word as two letters, as a two-letter word types it: what is left of a
   * word that is still read as the word.
   */
  twoLetter(word: string): string;
}

/** English's hooks. */
const en: LanguageHooks = {
  /**
   * The first letter and the last consonant ("jupiter" -> "jr", "piece" ->
   * "pc", "gently" -> "gy"): a consonant carries more of a word than a
   * vowel. Words with no consonant after the first letter keep their last
   * letter ("eau" -> "eu"). The vowels are the language's (language.json).
   */
  twoLetter(word) {
    if (word.length <= 2) return word;
    const rest = word.slice(1);
    return word[0]! + (rest.replace(vowelsPattern(), '').at(-1) ?? rest.at(-1)!);
  },
};

const HOOKS: Readonly<Record<(typeof LANGUAGE_HOOKS)[number], LanguageHooks>> = { en };

/** The installed language's hooks. */
export const hooks = (): LanguageHooks => HOOKS[catalog().language.language.hooks];

/** A word as two letters, by the installed language's hook: what a two-letter word types. */
export const twoLetter = (word: string): string => hooks().twoLetter(word);
