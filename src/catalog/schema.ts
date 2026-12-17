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

/** A share of a word pool: more than none, at most all of it. */
const share = z.number().gt(0).max(1);

/**
 * shared/presets.json: the presets and the choices' values (spec §5.7). Today
 * the comfort shares; the rest comes in phase 5.
 */
export const presetsSchema = z.strictObject({
  /**
   * The share of each word pool a typing comfort keeps, easiest-to-type words
   * first, strictest comfort first (load.ts checks they rise). The comforts
   * are the code's: a configuration names them.
   */
  comfortShares: z.strictObject({ strict: share, balanced: share, relaxed: share }),
});

/** The part every language shares. */
export const sharedSchema = z.strictObject({
  limits: limitsSchema,
  presets: presetsSchema,
});

// ---------------------------------------------------------------- layouts/<id>/

/** A width in keys: 1 is one key's width. */
const keyWidths = z.number().nonnegative();
/** A point on the board, in key widths: x from the left edge, y the row (0 is the first row). */
const point = z.strictObject({ x: keyWidths, y: keyWidths });
/** One character, as a key types it. */
const char = z.string().length(1, 'one character');
/** One key for each hand: "f" and "j". */
const keyPair = z.strictObject({ left: char, right: char });

/**
 * layouts/<id>/layout.json: a keyboard layout, as the typing model sees it.
 * load.ts checks the keys against each other: each character on the board
 * once, each row's shifted characters as many as its base ones, every key
 * under one finger, the named keys on the board.
 */
export const layoutFileSchema = z.strictObject({
  /** The layout's folder name: "us-qwerty". */
  id,
  /**
   * The rows of keys from the top, each its base (unshifted) characters and
   * its shifted ones, key for key, and how far its first key sits from the
   * left edge (the stagger: Tab is 1.5 keys wide, Caps Lock 1.75, Shift 2.25).
   * A key's x is its row's offset plus its place in the row; its y is the row.
   */
  rows: z.array(z.strictObject({ base: z.string().min(1), shifted: z.string().min(1), offset: keyWidths })).min(1),
  /** The base characters each finger presses, left pinky to right pinky: the first four are the left hand's. The thumb takes the space bar. */
  fingers: z.array(z.string().min(1)).length(8, 'eight fingers, left pinky to right pinky'),
  /** The space bar: its character and where the thumb meets it (y is the row below the last). */
  space: z.strictObject({ key: char, x: keyWidths, y: keyWidths }),
  /** Where a pinky holds each Shift key, left and right. */
  shiftKeys: z.array(point).min(1),
  /** Where each hand's index finger rests: one-finger and one-hand typing start there. */
  homeKeys: keyPair,
  /** Where each pinky rests on the home row. */
  pinkyHome: keyPair,
  /** Furthest a pinky may reach from home, in key widths, before it counts as a stretch. */
  pinkyReach: keyWidths,
  /** Furthest a key may be from a Shift key, in key widths, for one hand to hold Shift and press it. */
  oneHandShiftReach: keyWidths,
  /**
   * The press a character the layout has no key for (é, £, a tab) is charged
   * as, written as the character that press types: it takes a dead key, AltGr
   * or a compose sequence, so it is charged as a shifted key far from home.
   */
  offModelPress: char,
});

/** A cost or a time: never below zero. */
const amount = z.number().nonnegative();
/** How many characters a class holds. */
const size = z.number().int().positive();

/** layouts/<id>/typing.json: what typing on the layout costs and takes, and the characters it offers. */
export const typingFileSchema = z.strictObject({
  /** The cost of a move from one key to the next (lower is faster). */
  cost: z.strictObject({
    /** To the neighbouring key on the same row and hand: "as", "df", "fg". */
    roll: amount,
    /** The same key twice: "ll". */
    repeat: amount,
    /** Per key width of travel. */
    distance: amount,
    /** Per row crossed. */
    rowChange: amount,
    /** One finger moving between rows: "ed". */
    sameFinger: amount,
    /** To or from the space bar, which the thumb takes whatever the fingers do. */
    thumb: amount,
    /** Added for a shifted character. */
    shift: amount,
  }),
  /** The typing-time models, in seconds, one for each way of typing (difficulty.ts). */
  seconds: z.strictObject({
    /** Ten fingers: a base time per key, a share of each move's cost, and a time per Shift. About 55-60 wpm on easy text. */
    tenFinger: z.strictObject({ keystroke: amount, perCost: amount, shift: amount }),
    /** Two fingers, one a hand, each looking for its key: a base time per key, a time per key width each travels, and per Shift, pressed by the other finger. */
    twoFinger: z.strictObject({ keystroke: amount, perKey: amount, shift: amount }),
    /**
     * One hand: a base time per key, a time per key width it travels (a roll
     * travels `rollTravel` key widths), and per Shift, held by the same hand,
     * which takes a regrip (`farShift`) for a key out of its reach.
     */
    oneHand: z.strictObject({ keystroke: amount, perKey: amount, rollTravel: keyWidths, shift: amount, farShift: amount }),
  }),
  /** How many characters each class holds, for Raw's alphabet. Symbols are the printable marks and the space; "other" is about an alphabet. */
  classSizes: z.strictObject({ lower: size, upper: size, digit: size, symbol: size, other: size }),
  /** Every symbol on the layout: what a site accepts when it accepts anything. */
  allSymbols: z.string().min(1),
  /** The symbols a site is taken to accept when it says nothing. Separators and closing marks are drawn from them. */
  defaultAllowedSymbols: z.string(),
  /** Each row's name, from the top, then the space bar's: "home row". */
  rowNames: z.array(z.string().min(1)).min(2),
});

/** A keyboard layout. */
export const layoutSchema = z.strictObject({
  layout: layoutFileSchema,
  typing: typingFileSchema,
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

/**
 * The language hooks the code has (src/lib/language.ts, spec §5.6): the
 * English assumptions that are algorithms, not data. A language names the
 * hooks its algorithms use; a language whose algorithms differ adds its own
 * hook object there, and its id here.
 */
export const LANGUAGE_HOOKS = ['en'] as const;

/** languages/<code>/language.json: what the core needs to know about the language itself. */
export const languageFileSchema = z.strictObject({
  /** The locale numbers and lists are formatted in: "en". */
  locale: z.string().min(1),
  /** Which language hooks (src/lib/language.ts) its algorithms use: "en". */
  hooks: z.enum(LANGUAGE_HOOKS, { error: `hooks the code does not have: the language hooks are ${LANGUAGE_HOOKS.join(', ')}` }),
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

/** The word lists of words.json, by their key. */
export const WORD_LISTS = ['adjectives', 'nouns', 'verbs', 'adverbs', 'endings', 'prepositions'] as const;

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

/**
 * The slots of a sentence, as the code names them: a number, the parts of
 * speech a word list fills, and the joiner of two clauses. A language's
 * grammar arranges them and labels them; the code places the number and the
 * joiner and types each slot.
 */
export const SLOTS = ['num', 'adj', 'noun', 'verb', 'adv', 'end', 'prep', 'and'] as const;
/** The slots a word list fills: a clause is made of them. */
export const WORD_SLOTS = ['adj', 'noun', 'verb', 'adv', 'end', 'prep'] as const;

const slot = z.enum(SLOTS);
const wordSlot = z.enum(WORD_SLOTS);
/** One label for each slot. */
const slotLabel = z.string().min(1);
/** A word list of words.json, by its key. */
const wordList = z.enum(WORD_LISTS);

/**
 * languages/<code>/grammar.json: the sentence grammar. Every sentence is a
 * clause, or two joined by the joiner, with a number before one of its noun
 * phrases or none. The clauses' order is the order sentences are planned
 * in, so it is kept.
 */
export const grammarFileSchema = z.strictObject({
  /** The clauses, shortest first, each a complete sentence of word slots. */
  clauses: z.array(z.array(wordSlot).min(1)).min(1),
  /** Two clauses are joined only after a first clause of at least this many words: every clause may follow it. */
  joinedFirstClauseWords: z.number().int().positive(),
  /** The word that joins two clauses: the one word of the joiner's slot ("and"). */
  joiner: word,
  /** What a noun phrase follows: null for the start of the sentence, else the slot before it. */
  phraseStarts: z.array(slot.nullable()).min(1),
  /** The slots a number may go before when they start a noun phrase ("7 sleepy otters", "7 otters"). */
  numberPlacements: z.array(wordSlot).min(1),
  /** The number a sentence holds when at most one digit is required. It starts at 2 in English, so plural nouns stay grammatical. */
  numberRange: z.strictObject({ min: count, max: count }),
  /** The most digits a number the tool draws has, and so the most a rule may require: every number that long is built, so it stays small. */
  maxDigits: z.number().int().min(1).max(6),
  /** No pool is cut by a comfort share below this many words, so small lists keep some variety. */
  minPool: z.number().int().positive(),
  /** The word list each word slot draws from. */
  pools: z.strictObject({ adj: wordList, noun: wordList, verb: wordList, adv: wordList, end: wordList, prep: wordList }),
  /** The orders slots are taken in: which glue onto the next word as initials, which become initials first, which two letters first. */
  slotPriorities: z.strictObject({ small: z.array(slot), initial: z.array(slot), shorthand: z.array(slot) }),
  /** Each slot's name, as the plan's breakdown and the word chips show it (a message id from phase 7). */
  slotLabels: z.strictObject({ num: slotLabel, adj: slotLabel, noun: slotLabel, verb: slotLabel, adv: slotLabel, end: slotLabel, prep: slotLabel, and: slotLabel }),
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
  grammar: grammarFileSchema,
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
