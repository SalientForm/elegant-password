// The catalogue's schema: one zod schema for each kind of file, grouped into
// the three parts a catalogue is made of (README.md). A part is an object
// with one key per file, named after the file in camelCase: the language
// part's `language` is languages/<code>/language.json, its `commonPasswords`
// languages/<code>/common-passwords.json. Every object is strict, so a
// key the schema does not know is a mistake caught at load, not data the code
// silently never reads. The schemas grow phase by phase as the data moves in
// (docs/plans/2026-12-17-configuration-library-plan.md).

import { z } from 'zod';

/** An id as a configuration names it: lowercase words joined by hyphens. */
const id = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'an id is lowercase letters and digits joined by hyphens');

// ---------------------------------------------------------------- shared/

/** shared/limits.json: every limit a user can meet, and every work budget (spec §5.7). Empty until phase 5. */
export const limitsSchema = z.strictObject({});

/** The part every language shares. */
export const sharedSchema = z.strictObject({
  limits: limitsSchema,
});

// ---------------------------------------------------------------- layouts/<id>/

/** layouts/<id>/layout.json: a keyboard layout. Only its id until phase 3 brings the rows, fingers and reaches. */
export const layoutFileSchema = z.strictObject({
  /** The layout's folder name: "us-qwerty". */
  id,
});

/** A keyboard layout. */
export const layoutSchema = z.strictObject({
  layout: layoutFileSchema,
});

// ---------------------------------------------------------------- languages/<code>/

/** A word on a list: letters only (load.ts checks them against the alphabet and the length range). */
const word = z.string().min(1);
/** A list of words, in the order seeded draws index into. */
const words = z.array(word).min(1);
/** A set of letters written as one string: "aeiou". */
const letters = z.string().min(1);
/** A count spelled out, as a figure: 12. */
const count = z.number().int().nonnegative();

/** languages/<code>/language.json: what the core needs to know about the language itself. */
export const languageFileSchema = z.strictObject({
  /** The locale numbers and lists are formatted in: "en". */
  locale: z.string().min(1),
  /** Which language hooks (src/lib/language.ts) its algorithms use: "en". */
  hooks: id,
  /** The letters its words are spelled in, lowercase, in alphabetical order: an alphabet walk runs along it. */
  alphabet: letters,
  /** The vowels a word's shortened forms drop ("sweets" -> "swts"). */
  vowels: letters,
  /** The letters a word all but always has one of, for Strength: a run with none is not the language's text. */
  strengthVowels: letters,
  /** Symbols that often stand for a vowel (a -> @, i -> !), so a run beside one may be a word with its vowel swapped out. */
  vowelStandIns: z.string().min(1),
  /** Small words: the first to become capital initials or be dropped, never counted among a sentence's choices. */
  smallWords: words,
  /** Spellings a deliberate swap for typing ease must not make: they read as another word. */
  easeExcluded: z.array(word),
  /** Counts as a sentence spells them, from zero: a count past the last is written in figures. */
  numberWords: z.array(word).min(1),
  /** Large figures' words, largest first: 100 billion. */
  scales: z.array(z.strictObject({ word, size: z.number().positive() })).min(1),
  /** Number words the rules-text reader turns into figures ("eight characters"), with their values. */
  ruleNumberWords: z.record(z.string().min(1), count),
  /** The rule number words for 1 to 9 and for the tens from 20, which it reads joined ("twenty-one"). */
  units: z.array(word),
  tens: z.array(word),
  /** Padding's memorable runs of digits, by length: the first holds runs of one digit, the next of two, and so on. */
  paddingSequences: z.array(z.array(z.string().regex(/^[0-9]+$/, 'a padding sequence is digits')).min(1)).min(1),
  /** Runs of digits anyone would remember besides repeats and steps of one (2468, 13579), for Strength. */
  memorableDigitSets: z.array(z.string().regex(/^[0-9]{2,}$/, 'a memorable digit set is two digits or more')),
});

/** languages/<code>/words.json: the sentence grammar's word lists, in the order seeded draws index into. */
export const wordsFileSchema = z.strictObject({
  /** How many letters every word on the lists has; made-up nouns are cut to the same. */
  wordLength: z.strictObject({ min: count, max: count }),
  /** Describe a plural noun ("sleepy"). */
  adjectives: words,
  /** Plural, subject or object ("otters"). */
  nouns: words,
  /** Transitive, plural present ("paint"). */
  verbs: words,
  /** Sit before the verb ("gently"). */
  adverbs: words,
  /** Close the sentence ("tonight"). */
  endings: words,
  /** Open a trailing phrase ("near"). */
  prepositions: words,
});

/** languages/<code>/common-passwords.json: the most common passwords, most common first, an exact match with which is never allowed. */
export const commonPasswordsFileSchema = z.strictObject({
  /** Where the list comes from. */
  source: z.url(),
  passwords: z.array(z.string().min(1)).min(1),
});

/**
 * What a swap set is for. symbol, digit and spelling: built-in swaps a user
 * can switch off, dropped onto random letters (twists), each set a group in
 * the swaps panel. custom: the user's own swaps, which come from their
 * settings (its rules are empty: it gives them a label). ease: the deliberate
 * swaps for typing ease, which may carry positions.
 */
export const SWAP_KINDS = ['symbol', 'digit', 'spelling', 'custom', 'ease'] as const;

/** One character, as a tag symbol or closing mark is. */
const symbol = z.string().length(1, 'one character');

/** languages/<code>/swaps.json: the swap sets in the order they are listed and drawn from, and the symbols padding and closing draw on. */
export const swapsFileSchema = z.strictObject({
  sets: z
    .array(
      z.strictObject({
        id,
        kind: z.enum(SWAP_KINDS),
        /** The set's heading in the swaps panel and the prompt documents ("Symbol swaps"). */
        label: z.string().min(1),
        /** Its rules in the swap notation (swapRules.ts): "a>@ at>@", "s^>z", "c!eiyhk>k". */
        rules: z.string(),
      }),
    )
    .min(1),
  /** The symbols each length tag may start with, in order of preference. */
  tagSymbols: z.strictObject({ total: z.array(symbol).min(1), factor: z.array(symbol).min(1) }),
  /** The closing marks a sentence's plan prefers, in order: ".", "!", "?". */
  endPreference: z.array(symbol).min(1),
});

/** A language. */
export const languageSchema = z.strictObject({
  language: languageFileSchema,
  words: wordsFileSchema,
  swaps: swapsFileSchema,
  commonPasswords: commonPasswordsFileSchema,
});

// ---------------------------------------------------------------- the catalogue

/** A value and everything in it read-only, as a loaded catalogue is frozen. */
export type DeepReadonly<T> = T extends (infer U)[] ? readonly DeepReadonly<U>[] : T extends object ? { readonly [K in keyof T]: DeepReadonly<T[K]> } : T;

export type Shared = DeepReadonly<z.infer<typeof sharedSchema>>;
export type Layout = DeepReadonly<z.infer<typeof layoutSchema>>;
export type Language = DeepReadonly<z.infer<typeof languageSchema>>;

/** A catalogue: one shared part, one keyboard layout and one language, checked and frozen. */
export interface Catalog {
  readonly shared: Shared;
  readonly layout: Layout;
  readonly language: Language;
}

/** The three parts, by the name `Catalog` gives them. */
export type PartName = keyof Catalog;

/** Each part's schema. */
export const PART_SCHEMAS = { shared: sharedSchema, layout: layoutSchema, language: languageSchema } as const satisfies Record<PartName, z.ZodType>;
