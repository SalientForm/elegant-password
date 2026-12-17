// The catalogue's schema: one zod schema for each kind of file, grouped into
// the three parts of a catalogue's base and the domains loaded beside it
// (README.md). A part is an object with one key per file, named after the
// file in camelCase: the language part's `language` is
// languages/<code>/language.json; the domain `commonPasswords` is
// languages/<code>/common-passwords.json. Every object is strict, so a
// key the schema does not know is a mistake caught at load, not data the code
// silently never reads.

import { z } from 'zod';

/** An id as a configuration names it: lowercase words joined by hyphens. */
const id = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'an id is lowercase letters and digits joined by hyphens');

// ---------------------------------------------------------------- shared/

/** A whole number above zero. */
const positive = z.number().int().positive();
/** A whole number, zero or more. */
const whole = z.number().int().nonnegative();
/** A range of whole numbers (load.ts checks min <= max). */
const range = z.strictObject({ min: whole, max: whole });

/**
 * shared/limits.json: every limit a user can meet, and every work budget
 * (docs/decisions.md, "The configuration library"). Cache sizes are
 * implementation tuning and stay code.
 */
export const limitsSchema = z.strictObject({
  /** The shortest a length rule may be. */
  minLength: positive,
  /** The longest password the tool makes, and so the longest any length rule may be. */
  maxLength: positive,
  /** The fewest and the most suggestions one batch may ask for. */
  minCount: positive,
  maxCount: positive,
  /** The highest strength target, in bits. */
  maxTargetBits: positive,
  /** The most of each option a user may ask for: minimum swaps, capital initials, two-letter words, made-up nouns. */
  maxTwists: whole,
  maxInitials: whole,
  maxShorthand: whole,
  maxMadeUp: whole,
  /** The most of each class a rule may require (the most digits is the grammar's maxDigits: every number that long is built). */
  maxUppercase: whole,
  maxLowercase: whole,
  maxSymbols: whole,
  /**
   * The longest sentence or hint either front end takes, in UTF-16 units (the user's limit, 2026-10-21). Scoring a
   * text is quadratic in places (the alignment, the twist count), so the length is capped rather than left open; at
   * 512 the longest permitted batch answers in about a quarter of a second on a desktop (docs/decisions.md, "The
   * engine's budget"). A made hint may be longer: what fitting adds (maxMadeHintLength in src/lib/validation.ts).
   */
  maxHintLength: positive,
  /**
   * The longest rules text either front end reads, in UTF-16 units. A sign-up form's rules with the labels and advice
   * copied round them fit several times over; a longer text is refused, never cut, so no rule past the cut is dropped
   * unseen. At 2,000 the worst text measured reads in about 3 ms on a desktop (docs/decisions.md, "Limits and caches").
   */
  maxRulesTextLength: positive,
  /**
   * The largest configuration text, in bytes, a reader takes. A configuration is a few hundred bytes; anything this big
   * is the wrong file. tep checks a file's size before reading it, configFromYaml a text's before parsing it.
   */
  maxConfigBytes: positive,
  /** The most letters a custom swap replaces, and the most characters it puts in their place. */
  maxMappingLength: positive,
  /** The range of "Shrink words of N+ letters". */
  shrinkFrom: range,
  /** The range of "Compress toward N characters": up to the longest password the tool makes. */
  targetLength: range,
  /** The fitting work one batch may spend (src/lib/fromSentence.ts): about a second on a desktop. */
  fitBudget: positive,
  /**
   * The fitting work one search for fixes may spend over all its tries (src/lib/fitFixes.ts): what one batch may. A try
   * of an ordinary sentence spends a few thousand units; a long sentence under rules nothing meets could spend a
   * batch's whole budget on every try. When it is spent the tries left make nothing, so the search ends with the fixes
   * found so far.
   */
  fitFixesWork: positive,
  /** The characters one word's spellings may take, written out (src/lib/twists.ts). */
  spellingBudget: positive,
  /** The fitting work a batch that came up short spends walking its versions (src/lib/fromSentence.ts): an eighth of fitBudget, some tens of milliseconds. */
  versionWalkWork: positive,
  /** The most sentences one batch draws, the first included, while fitting each one fails: then the last one's error stands. */
  maxSentenceDraws: positive,
  /**
   * The most sentences one batch draws, the first included, while the plan reaches the target but fitting takes every
   * card below it: a shortened sentence can read as fewer bits than its plan counted on. At the defaults about one
   * draw in 600 does, so a third all but never; and no more, since under fitting options that miss every time each
   * draw is one more fitting.
   */
  maxTargetDraws: positive,
  /**
   * Longer than this, in milliseconds, one piece of work is a failure (the user's line, 2026-10-21): the web app shows
   * its slow-work notice, and `pnpm measure:wizard` fails a tep config question.
   */
  slowMs: positive,
});

/** A share of a word pool: more than none, at most all of it. */
const share = z.number().gt(0).max(1);

/** The requirement fields, in the form's order: the code reads each one. */
export const REQUIREMENT_KEYS = [
  'minLength', 'maxLength', 'minUppercase', 'minLowercase', 'minDigits', 'minSymbols', 'allowedSymbols', 'allowSpaces', 'separator', 'includeNumber',
  'targetBits', 'shortest', 'comfort', 'twists', 'initials', 'shorthand', 'madeUp', 'glue', 'avoidPinkyStretch', 'shiftReach', 'easeSwaps', 'count',
] as const;
/** The site's rules among them: what a site preset sets. */
export const RULE_KEYS = ['minLength', 'maxLength', 'minUppercase', 'minLowercase', 'minDigits', 'minSymbols', 'allowedSymbols', 'allowSpaces'] as const;
/** The options a typing mode sets, in the order the Scoring page lists them. */
export const PROFILE_KEYS = ['targetBits', 'shortest', 'comfort', 'avoidPinkyStretch', 'shiftReach', 'easeSwaps', 'separator', 'includeNumber', 'twists', 'initials', 'shorthand', 'madeUp', 'glue'] as const;
/** The typing modes: the code types each its own way (difficulty.ts). */
export const TYPING_MODE_IDS = ['two-finger', 'ten-finger', 'one-handed', 'quick'] as const;
/** The comforts, strictest first. */
export const COMFORTS = ['strict', 'balanced', 'relaxed'] as const;
/** The orders suggestions can be shown in. */
export const SORT_ORDERS = ['memorability', 'difficulty', 'strength'] as const;
/** How fitting shrinks long words. */
export const SHRINK_STYLES = ['none', 'vowels', 'ends'] as const;
/** The tags that end padding. */
export const LENGTH_TAGS = ['total', 'factor', 'none'] as const;
/** The app modes. */
export const APP_MODE_IDS = ['sentences'] as const;
/** The difficulty rubric's criteria: the code measures each one (difficulty.ts's measure). */
export const CRITERION_IDS = ['characters', 'seconds', 'averageReach', 'rowJumpShare', 'rollShare', 'sameFingerPer10', 'shiftAndCase', 'farShifts', 'offLetterKeys', 'pinkyStretches', 'chunks'] as const;
/** What stops planning, by code (generate.ts's planProblem). */
export const PLAN_PROBLEM_CODES = ['no-fit', 'too-few-letters', 'no-closing', 'rules'] as const;
/** The colour bands a reading falls in. */
export const BANDS = ['high', 'mid', 'low'] as const;
/** zxcvbn's four words, weakest first, as src/lib/zxcvbnReading.ts reads its crack time. */
export const ZXCVBN_LABELS = ['very weak', 'weak', 'good', 'strong'] as const;

/**
 * A message's id: its file and its key, "core.field.minLength.label" (a
 * message of languages/<code>/messages/core.json). Data names its labels,
 * hints and notes by id; load.ts checks that each id is a message.
 */
export const MESSAGE_ID = /^[a-z][A-Za-z0-9]*(?:\.[A-Za-z0-9-]+)+$/;
const messageId = z.string().regex(MESSAGE_ID, 'a message id: its file and key, such as core.field.minLength.label');
/** A label, hint or note: a message, by id. The code fills in its values (`{lengths}`, `{oneHandShiftReach}`). */
const text = messageId;
/** A list of other names something is also taken by. */
const aliases = z.array(id);
/** Symbols as one string, or the layout's: every symbol on it, or the ones a site is taken to accept when it says nothing. */
const symbols = z.union([z.string(), z.strictObject({ layout: z.enum(['allSymbols', 'defaultAllowedSymbols']) })]);
/** A strength in bits, or a strength preset by id. */
const bitsOrPreset = z.union([z.number().nonnegative(), id]);

/** A requirement field: its default, and how messages name it. */
const field = <T extends z.ZodType>(value: T) => z.strictObject({ default: value, label: text, heading: text.optional() });

/** The site's rules a preset states: each a value of its field; a rule left out keeps the default. */
const ruleValues = z.strictObject({
  minLength: positive.optional(),
  maxLength: positive.optional(),
  minUppercase: whole.optional(),
  minLowercase: whole.optional(),
  minDigits: whole.optional(),
  minSymbols: whole.optional(),
  allowedSymbols: symbols.optional(),
  allowSpaces: z.boolean().optional(),
});

/** The options a typing mode sets, each a value of its field; one left out is the defaults'. */
const profileValues = z.strictObject({
  targetBits: bitsOrPreset.optional(),
  shortest: z.boolean().optional(),
  comfort: z.enum(COMFORTS).optional(),
  avoidPinkyStretch: z.boolean().optional(),
  shiftReach: z.boolean().optional(),
  easeSwaps: z.boolean().optional(),
  /** Automatic, or a space where the site allows one (else Automatic). */
  separator: z.enum(['auto', 'space-if-allowed']).optional(),
  includeNumber: z.boolean().optional(),
  twists: whole.optional(),
  initials: whole.optional(),
  shorthand: whole.optional(),
  madeUp: whole.optional(),
  glue: z.boolean().optional(),
});

/** A choice from a list the code knows: its id (its name in a configuration), other names, its label and a sentence about it. */
const choice = <T extends readonly [string, ...string[]]>(ids: T) => z.strictObject({ id: z.enum(ids), aliases, label: text, hint: text });
/** One of each of the code's choices, in the order they are shown (load.ts checks each is there once). */
const choices = <T extends readonly [string, ...string[]]>(ids: T) => z.array(choice(ids)).min(1);

/** One mode's profile: its options, and why an option has no meaning in it. */
const modeProfile = z.strictObject({ values: profileValues, unused: z.array(z.strictObject({ key: z.enum(PROFILE_KEYS), reason: text })) });

/**
 * shared/presets.json: the requirement fields' defaults, the presets, the
 * typing modes and their profiles, the choices and their values, the
 * default sentence options, the sort orders and tep's own defaults. Labels,
 * hints, notes and headings are message ids.
 */
export const presetsSchema = z.strictObject({
  /** Every requirement field, in the form's order: its default and how messages name it (and, where it differs, its heading). */
  requirementFields: z.strictObject({
    minLength: field(positive),
    maxLength: field(positive),
    minUppercase: field(whole),
    minLowercase: field(whole),
    minDigits: field(whole),
    minSymbols: field(whole),
    allowedSymbols: field(symbols),
    allowSpaces: field(z.boolean()),
    separator: field(z.string()),
    includeNumber: field(z.boolean()),
    targetBits: field(z.number().nonnegative()),
    shortest: field(z.boolean()),
    comfort: field(z.enum(COMFORTS)),
    twists: field(whole),
    initials: field(whole),
    shorthand: field(whole),
    madeUp: field(whole),
    glue: field(z.boolean()),
    avoidPinkyStretch: field(z.boolean()),
    shiftReach: field(z.boolean()),
    easeSwaps: field(z.boolean()),
    count: field(positive),
  }),
  /** The strength presets, weakest first: a target in bits each. */
  strengthPresets: z.array(z.strictObject({ id, aliases, label: text, bits: z.number().nonnegative(), hint: text })).min(1),
  /**
   * The site presets, the first the defaults (it states no rules: what tep's
   * questions and pasted rules start from). A rule a preset leaves out is the
   * default's. `{lengths}` in a note or hint is the preset's length range.
   */
  sitePresets: z.array(z.strictObject({ id, aliases, label: text, note: text, hint: text, rules: ruleValues })).min(1),
  /** The typing modes, in the order they are shown. `{oneHandShiftReach}` in a hint is the layout's. */
  typingModes: z.array(z.strictObject({ id: z.enum(TYPING_MODE_IDS), aliases, label: text, hint: text })).min(1),
  /** The mode a score is for when none is named (and a score stored before modes existed was). */
  defaultTypingMode: z.enum(TYPING_MODE_IDS),
  /** Each typing mode's options, over the requirement defaults with the Automatic separator. */
  modeProfiles: z.strictObject({ 'ten-finger': modeProfile, 'two-finger': modeProfile, 'one-handed': modeProfile, quick: modeProfile }),
  /** The lists a user picks from, in the order they are shown. */
  choices: z.strictObject({
    appModes: choices(APP_MODE_IDS),
    defaultAppMode: z.enum(APP_MODE_IDS),
    /** `{share}` in a hint is the share of words the comfort keeps, `{dropped}` the share it drops. */
    comforts: choices(COMFORTS),
    /** The separators that are not one symbol: Automatic, a space, none. */
    separators: z.array(z.strictObject({ id, aliases, value: z.enum(['auto', ' ', '']), label: text, hint: text })).min(1),
    /** The symbol offered as an example of a separator of your own. */
    separatorExample: z.string().length(1, 'one character'),
    sorts: choices(SORT_ORDERS),
    shrinks: choices(SHRINK_STYLES),
    lengthTags: choices(LENGTH_TAGS),
  }),
  /** How a sentence is fitted until the user changes it. */
  defaultSentenceOptions: z.strictObject({
    shrink: z.enum(SHRINK_STYLES),
    shrinkFrom: positive,
    allowDropping: z.boolean(),
    smallWordInitials: z.boolean(),
    /** Compress toward this many characters; null for only the site's maximum. */
    targetLength: positive.nullable(),
    padding: z.boolean(),
    lengthTag: z.enum(LENGTH_TAGS),
  }),
  /** The order suggestions are shown in by default, and the keys that break each order's ties, in turn. */
  sortOrders: z.strictObject({
    default: z.enum(SORT_ORDERS),
    then: z.strictObject({ memorability: z.array(z.enum(SORT_ORDERS)), difficulty: z.array(z.enum(SORT_ORDERS)), strength: z.array(z.enum(SORT_ORDERS)) }),
  }),
  /**
   * The share of each word pool a typing comfort keeps, easiest-to-type words
   * first, strictest comfort first (load.ts checks they rise).
   */
  comfortShares: z.strictObject({ strict: share, balanced: share, relaxed: share }),
  /** tep's own defaults. */
  cli: z.strictObject({
    /** How many passwords tep g makes when the count is not set: at a terminal, and when its output is piped. */
    countAtTerminal: positive,
    countPiped: positive,
    wizard: z.strictObject({
      /** The order tep config asks the rules in, one by one, by field name: each limits the next. */
      ruleOrder: z.array(z.string().min(1)).min(1),
      /** The values an unanswered question is checked with where the loosest is not the least a count can be or a switch off, by field name. */
      loosest: z.record(z.string().min(1), z.union([z.string(), z.number(), z.boolean()])),
      /** Values with no single loosest one (glue, the separator), each way an unanswered one is tried. */
      variants: z.array(z.record(z.string().min(1), z.union([z.string(), z.number(), z.boolean()]))).min(1),
    }),
    /** The values in examples of flags: a number, by the kind of value a setting takes, by what a flag that is not a setting takes, and any other text. */
    examples: z.strictObject({ int: whole, kinds: z.record(z.string().min(1), z.string().min(1)), meta: z.record(z.string().min(1), z.string().min(1)), text: z.string().min(1) }),
  }),
});

/** A criterion's cut-points: the values at which it reaches levels 1 to 4. */
const cutPoints = z.tuple([z.number(), z.number(), z.number(), z.number()]);
/** How a criterion's value reads: as a percentage, or with so many digits after the point and a unit. */
const format = z.union([z.literal('percent'), z.strictObject({ digits: whole, unit: z.string().optional() })]);
/** Bits, or a score out of 100, at which a reading turns green and yellow. */
const band = z.strictObject({ green: z.number(), yellow: z.number() });
/** A criterion: its name, what it measures, whether a lower value is harder, how its value reads, and its cut-points. */
const criterion = z.strictObject({ name: text, measures: text, higherIsEasier: z.boolean().optional(), format, cutPoints });
/** A rubric: each criterion's weight (they add up to 100), in display order, and where the mode reads one its own way. */
const rubric = z.strictObject({
  weights: z.partialRecord(z.enum(CRITERION_IDS), positive),
  own: z.partialRecord(z.enum(CRITERION_IDS), z.strictObject({ cutPoints: cutPoints.optional(), measures: text.optional() })),
});

/** shared/scoring.json: the difficulty rubric, the memorability weights, the bands and the strength model's figures. */
export const scoringSchema = z.strictObject({
  /** The difficulty levels' names (message ids), easiest first: a criterion's level is how many cut-points it reached. */
  levels: z.array(text).length(5, 'five levels, Effortless to Hard'),
  /** The points each level spans: 0-20, 21-40 and so on. */
  levelWidth: positive,
  /** Each criterion: its name, what it measures, how its value reads and its standard (ten-finger) cut-points. `{oneHandShiftReach}` is the layout's. */
  criteria: z.strictObject(Object.fromEntries(CRITERION_IDS.map((c) => [c, criterion])) as Record<(typeof CRITERION_IDS)[number], typeof criterion>),
  /** Each typing mode's rubric. */
  rubrics: z.strictObject({ 'two-finger': rubric, 'ten-finger': rubric, 'one-handed': rubric, quick: rubric }),
  /** Memorability: the weights of fidelity and brevity, the lengths brevity falls between, and the points a random swap costs. */
  memorability: z.strictObject({ fidelityWeight: z.number().min(0).max(1), brevityWeight: z.number().min(0).max(1), shortAt: whole, longAt: whole, swapPenalty: whole, maxSwapPenalty: whole }),
  /** The badges' colour bands: strength in bits (from), memorability out of 100 (above). */
  bands: z.strictObject({ strength: band, memorability: band }),
  /** The word for each strength band. */
  strengthWords: z.strictObject({ high: text, mid: text, low: text }),
  /** The attackers a time to crack is worked out for. */
  attackScenarios: z.array(z.strictObject({ scenario: text, guessesPerSecond: z.number().positive() })).min(1),
  /** zxcvbn's words: each one's colour band, and the crack times it covers (in the order the Scoring page lists them). */
  zxcvbn: z.strictObject({
    bands: z.strictObject({ strong: z.enum(BANDS), good: z.enum(BANDS), weak: z.enum(BANDS), 'very weak': z.enum(BANDS) }),
    levels: z.strictObject({ 'very weak': text, weak: text, good: text, strong: text }),
  }),
  /** Strength's figures (src/lib/strength.ts): bits per letter of text, the picks a memorable digit run, a symbol and a walk count as, and the shortest walks. */
  strength: z.strictObject({ bitsPerLetter: z.number().positive(), memorableDigitsChoices: positive, symbolChoices: positive, keyWalkChoices: positive, minKeyWalk: positive, minConsonantWalk: positive }),
  /** The requirement fields each planning problem comes down to, for naming where their values came from. */
  planProblemFields: z.strictObject({
    'no-fit': z.array(z.enum(REQUIREMENT_KEYS)),
    'too-few-letters': z.array(z.enum(REQUIREMENT_KEYS)),
    'no-closing': z.array(z.enum(REQUIREMENT_KEYS)),
    rules: z.array(z.enum(REQUIREMENT_KEYS)),
  }),
});

/** One mode's measured means. */
const modeMeasure = z.strictObject({ difficulty: z.number(), tenFinger: z.number(), bits: z.number(), memorability: z.number(), length: z.number() });
/** A figure for each typing mode. */
const byMode = <T extends z.ZodType>(value: T) => z.strictObject({ 'two-finger': value, 'ten-finger': value, 'one-handed': value, quick: value });

/**
 * shared/measures.json: what each typing mode's options measure at the
 * Typical site rules, means over `n` suggestions a mode. `pnpm
 * measure:modes` writes it; never edit it by hand.
 */
export const measuresSchema = z.strictObject({
  asOf: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'a date: YYYY-MM-DD'),
  n: positive,
  /** The site rules measured at, as the measuring wrote them: a note in the record, never shown. */
  rules: z.string().min(1),
  /** The ten-finger options scored in each mode: the yardstick a profile has to beat. */
  defaults: byMode(z.number()),
  byMode: byMode(modeMeasure),
});

/** The part every language shares. */
export const sharedSchema = z.strictObject({
  limits: limitsSchema,
  presets: presetsSchema,
  scoring: scoringSchema,
  measures: measuresSchema,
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
  /** Each row's name, from the top, then the space bar's ("home row"), as message ids. */
  rowNames: z.array(text).min(2),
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
 * The language hooks the code has (src/lib/language.ts; src/catalog/README.md, "Language hooks"): the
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
  /**
   * How a list is joined ({name, list} in a message): what goes between
   * its items, and before the last one in a list of "and" or of "or"
   * ("a, b and c": no comma before the last). Plural cases are the
   * locale's (Intl.PluralRules), and numbers are written in its way.
   */
  list: z.strictObject({ separator: z.string().min(1), and: z.string().min(1), or: z.string().min(1) }),
  /**
   * The indefinite article a word or phrase takes: `beforeVowel` ("an")
   * when it starts with one of `vowels`, else `other` ("a").
   */
  indefiniteArticle: z.strictObject({ other: word, beforeVowel: word, vowels: letters }),
  /** The mark that ends a sentence ("."): a sentence carried into another as a clause leaves it out. */
  fullStop: z.string().min(1),
  /** The marks that end a sentence, the full stop among them: a text ending in one is a sentence already. */
  sentenceEnds: z.string().min(1),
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
/** One label for each slot: a message id. */
const slotLabel = text;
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
  /** Each slot's name, as the plan's breakdown and the word chips show it (a message id). */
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
        /** The set's heading in the swaps panel and the prompt documents ("Symbol swaps"): a message id. */
        label: text,
        /** One swap of the set, as a card names a swap's kind ("symbol swap"): a message id. */
        one: text,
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

/**
 * The kinds of character the rules-text reader finds mentioned, in the order
 * it looks for them: where two mentions start at one place and are as long,
 * the first found is kept.
 */
export const MENTION_KINDS = ['symbol', 'upper', 'lower', 'digit', 'space', 'letter'] as const;
/** The kinds a choice can be among ("at least 3 of ..."): the counted ones, and letters, which every password has. */
export const CHOICE_KINDS = ['upper', 'lower', 'digit', 'symbol', 'letter'] as const;
/** The kinds with a count of their own. */
export const COUNT_KINDS = ['upper', 'lower', 'digit', 'symbol'] as const;
/**
 * What a length pattern's numbers say: exactly that many; a range (two
 * numbers); at least, or more than; at most, or fewer than.
 */
export const LENGTH_READINGS = ['exactly', 'range', 'min', 'above', 'max', 'below'] as const;
/**
 * The cues' polarities, in the order the reader tries them where two start
 * at one place ("not required" before "not", "must not" before "must"):
 * optional, not a cue at all ("no fewer than" is a length), ruled out,
 * allowed and required.
 */
export const CUE_POLARITIES = ['optional', 'ignored', 'ruledOut', 'allowed', 'required'] as const;

/**
 * A regular expression's source, as the rules-text reader's patterns are
 * written (patterns.ts): it may name a piece as {name}. load.ts expands
 * each and checks that it compiles.
 */
const pattern = z.string().min(1);
/** One pattern, or a list of alternatives, any one of which matches (patterns.ts). */
const alternatives = z.union([pattern, z.array(pattern).min(1)]);
/** A few words as the text says them, lowercase: "at least". */
const phrase = z.string().regex(/^[^\sA-Z](?:[^A-Z]*\S)?$/, 'lowercase words, with no white space at either end');
const choiceKinds = z.array(z.enum(CHOICE_KINDS)).min(1);

/**
 * languages/<code>/rule-text.json: the rules-text reader's vocabulary
 * (src/lib/ruleText.ts): the words and patterns it reads a site's pasted
 * rules with. The reader's control flow, the order it reads in, stays code
 * (the language's hooks); the text it reads has been made plain lowercase
 * ASCII by then, so the patterns are written for that.
 */
export const ruleTextFileSchema = z.strictObject({
  /** Abbreviations whose full stop ends no sentence: "e.g." reads "eg". Written without their last full stop. */
  abbreviations: z.array(phrase),
  /** Signs read as words: "≥" is "at least". */
  signs: z.record(z.string().min(1), phrase),
  /** Ranges that name a kind when they stand alone ("A-Z", or "[A-Z]"), and the word each reads as. Read before the text is lowercased. */
  classRanges: z.record(z.string().min(1), phrase),
  /** Patterns of words that say nothing about the rules and would be misread ("base 10 digits" is not ten of them): blanked out. */
  noise: z.array(pattern),
  /** The words that may join a symbol list's symbols ("! or @"). */
  listJoiners: z.array(phrase).min(1),
  /** Near a list of two symbols, what makes it a list rather than punctuation ("one of $%"). */
  listCue: alternatives,
  /** Just before a symbol list, what makes it examples ("such as !@#"), not the set the site accepts. */
  exampleCue: alternatives,
  /** The pieces the patterns name as {name}: shared parts of patterns, such as a length's number or its unit. */
  pieces: z.record(z.string().regex(/^[A-Za-z]\w*$/, 'a piece is named with a letter, then letters and digits'), alternatives),
  /** How lengths are said. */
  lengths: z.strictObject({
    /** A clause with this in it is about length, so a number in it may be one: "characters", "long". */
    aboutLength: pattern,
    /** A clause with this in it names length outright, so a bare range in it ("Length: 8-64") is one. */
    namesLength: pattern,
    /**
     * The length patterns, read in this order, each match blanked out so it
     * is not read again. A pattern's numbers are its groups of digits, in
     * order: one, or two for a range. `needs`: the clause must be about
     * length (aboutLength) or name it (namesLength) for the pattern to be
     * tried.
     */
    patterns: z
      .array(z.strictObject({ pattern: alternatives, reads: z.enum(LENGTH_READINGS), needs: z.enum(['aboutLength', 'namesLength']).optional() }))
      .min(1),
    /** A number of characters said with no cue ("must be 8 characters"), read as a minimum when nothing else is said. Its number is its one group. */
    bare: alternatives,
  }),
  /** How each kind of character is mentioned ("uppercase letters", "special characters"). */
  kinds: z.strictObject(Object.fromEntries(MENTION_KINDS.map((k) => [k, alternatives])) as Record<(typeof MENTION_KINDS)[number], typeof alternatives>),
  /** The cues that give a mention its meaning, by polarity, each a list of alternatives. A cue captures no group of its own. */
  cues: z.strictObject(Object.fromEntries(CUE_POLARITIES.map((p) => [p, z.array(pattern).min(1)])) as Record<(typeof CUE_POLARITIES)[number], z.ZodArray<typeof pattern>>),
  /**
   * A count just before a mention ("at least 2", "no more than 3", "an"),
   * at the end of what precedes it. Groups: a cue that makes it a most,
   * the count (or the article that means one), "of each".
   */
  countTail: alternatives,
  /** A count just after a mention ("digits: 2", "(min 2)"). Groups: the count after a colon or equals sign, else after a cue. */
  countAfter: alternatives,
  /** What splits the words before or after a mention into pieces of their own: commas, "but", "and"... */
  split: alternatives,
  /** Words about where in the password something goes ("leading", "end"): a rule about spaces there is not about spaces. */
  edge: alternatives,
  /** Just before a symbol list, what makes it the exceptions ("any symbol except"). */
  except: alternatives,
  /**
   * A count of kinds: "at least 3 of the following 4", "3 character types".
   * Groups: the count, "following" or the like, the total, "following"
   * again, a class word after "of", a class word alone.
   */
  choice: alternatives,
  /** What joins two kinds into a choice of one: "a number or a symbol". */
  orGap: alternatives,
  /** "Letters and numbers only" and its synonyms: no symbols, and no spaces unless the text allows them. */
  onlyAlnum: alternatives,
  /** The kinds "3 of 4 character types" means when it names none. */
  usualKinds: z.array(z.enum(COUNT_KINDS)).min(1),
  /** The order kinds are said in. */
  saidOrder: choiceKinds,
  /** The order a choice keeps kinds in when nothing else decides: letters (every password has them), then the cheapest to type. */
  cheapest: choiceKinds,
});

/** A message's key within its file: words joined by dots, "validation.tooLong". */
const messageKey = z.string().regex(/^[a-z][A-Za-z0-9]*(?:\.[A-Za-z0-9-]+)*$/, 'a message key: words joined by dots, such as validation.tooLong');

/**
 * languages/<code>/messages/<file>.json: messages by key, each written in
 * the message format (messageFormat.ts). A message's id is its file's name
 * and its key: core.json's `validation.tooLong` is `core.validation.tooLong`.
 * load.ts reads each one, so a message that is not written right stops
 * loading.
 */
export const messagesFileSchema = z.record(messageKey, z.string());

/**
 * The message files of a language: core.json, the core's (src/lib);
 * config.json, a configuration's (src/lib/config); cli.json, tep's
 * (src/cli); web.json, the web app's (src/App.tsx, src/components,
 * src/state, src/frameGuard.ts); scoring-page.json, the Scoring page's
 * prose; prompts.json, the Fun page's two prompt documents (src/prompts). A
 * file's name in camelCase is its messages' first word:
 * scoring-page.json's are scoringPage.*.
 */
export const MESSAGE_FILES = ['core', 'config', 'cli', 'web', 'scoringPage', 'prompts'] as const;

/**
 * A language's base: the files every front end reads from its first page,
 * loaded with the catalogue. Its common passwords, its rules-text vocabulary
 * and its message files other than core.json are domains (below), loaded
 * when a front end first needs them.
 */
export const languageSchema = z.strictObject({
  language: languageFileSchema,
  words: wordsFileSchema,
  grammar: grammarFileSchema,
  swaps: swapsFileSchema,
  /** The base's one message file, core.json: the core's (src/lib). Every other message file is a domain. */
  messages: z.strictObject({ core: messagesFileSchema }),
});

// ---------------------------------------------------------------- the domains

/**
 * The domains: files a catalogue holds beyond its base, each checked and
 * installed when a front end first needs it rather than at startup
 * (load.ts, README.md "Base and domains"). Each is one file of the language;
 * a message file other than core.json is the domain `messages.<file>`.
 */
export const DOMAIN_SCHEMAS = {
  commonPasswords: commonPasswordsFileSchema,
  ruleText: ruleTextFileSchema,
  'messages.config': messagesFileSchema,
  'messages.cli': messagesFileSchema,
  'messages.web': messagesFileSchema,
  'messages.scoringPage': messagesFileSchema,
  'messages.prompts': messagesFileSchema,
} as const satisfies Record<string, z.ZodType> & Record<`messages.${Exclude<(typeof MESSAGE_FILES)[number], 'core'>}`, z.ZodType>;

/** A domain's name: `commonPasswords`, `messages.web`. */
export type DomainName = keyof typeof DOMAIN_SCHEMAS;

/** Every domain's name. */
export const DOMAIN_NAMES = Object.keys(DOMAIN_SCHEMAS) as DomainName[];

// ---------------------------------------------------------------- the catalogue

/** A value and everything in it read-only, as a loaded catalogue is frozen. */
export type DeepReadonly<T> = T extends (infer U)[] ? readonly DeepReadonly<U>[] : T extends object ? { readonly [K in keyof T]: DeepReadonly<T[K]> } : T;

export type Shared = DeepReadonly<z.infer<typeof sharedSchema>>;
export type Layout = DeepReadonly<z.infer<typeof layoutSchema>>;
export type Language = DeepReadonly<z.infer<typeof languageSchema>>;
/** Each domain's data, checked and frozen. */
export type DomainData = { readonly [N in DomainName]: DeepReadonly<z.infer<(typeof DOMAIN_SCHEMAS)[N]>> };
export type CommonPasswords = DomainData['commonPasswords'];
export type RuleText = DomainData['ruleText'];

/**
 * A catalogue: one shared part, one keyboard layout and one language's base, checked and frozen. Its domains are held
 * beside it, by the catalogue (load.ts), and read through the core's `domain` (src/lib/catalog.ts).
 */
export interface Catalog {
  readonly shared: Shared;
  readonly layout: Layout;
  readonly language: Language;
}

/** The three parts, by the name `Catalog` gives them. */
export type PartName = keyof Catalog;

/** Each part's schema. */
export const PART_SCHEMAS = { shared: sharedSchema, layout: layoutSchema, language: languageSchema } as const satisfies Record<PartName, z.ZodType>;
