// A site's requirements: their shape, defaults and names, every way they
// can contradict themselves, and the checks a finished password must pass.
// The contradictions are found by one pure function so the form, the
// provider, stored settings and the engine all agree. A problem names the
// fields at fault, first the one where it is shown, so the form can put it
// beside what fixes it; Submit, Ctrl+Enter and Refresh stay off while there
// is any. What this cannot know without the word lists (no sentence of
// these words fits 8-10 characters) is found by planning, so the engine
// still reports that after Submit, and never makes a password that breaks a
// rule instead. generate.ts re-exports all of it, so callers keep one import
// for requirements.

import { bundled } from './catalog';
import { commonPasswordCount, commonPasswordProblem, commonRank } from './common';
import { comforts, type Comfort } from './grammar';
import { lookupKey } from './keyboard';
import { capitalise, MAX_HINT_LENGTH, plural, wordList } from './text';

/**
 * What goes between words: 'auto' (Automatic: see resolveSeparator), ''
 * (nothing), or one character: a space, or any symbol the site allows.
 */
export type Separator = string;

export interface RequirementCheck {
  rule: string;
  met: boolean;
  how: string;
}

/** The shortest a length rule may be, and the fewest suggestions a batch may ask for. */
export const MIN_LENGTH = 1;
export const MIN_COUNT = 1;
export const MAX_LENGTH = 128;

/**
 * The longest hint the engine makes, and so the longest any part of the
 * tool takes back (the library's scorePassword, the stored cards): the
 * sentence at its cap and what fitting adds to it. Without padding that is
 * a leading number, a number for the digit rule (MAX_DIGITS and a space
 * each) and made-up nouns longer than the nouns they stand for, a few dozen
 * characters. Padding comes only when every word is typed whole, and then
 * all it adds is typed in the password too (at most MAX_LENGTH characters,
 * one at least a piece) with a space before each piece in the hint: at most
 * twice MAX_LENGTH. A 512-character sentence of one word and punctuation,
 * padded to 128, makes a hint of some 655.
 */
export const MAX_MADE_HINT_LENGTH = MAX_HINT_LENGTH + 2 * MAX_LENGTH;
export const MAX_TARGET_BITS = 256;
export const MAX_COUNT = 20;
export const MAX_TWISTS = 3;
export const MAX_INITIALS = 3;
export const MAX_SHORTHAND = 3;
export const MAX_MADE_UP = 3;
export const MAX_UPPERCASE = 8;
export const MAX_LOWERCASE = 8;
/**
 * The most digits a rule may require: the most a number the tool draws has
 * (grammar.json's maxDigits). The bundled language's, as the limits below
 * are built when this module loads, until the limits come into the
 * catalogue (EP-M2.1 phase 5).
 */
export const MAX_DIGITS = bundled().language.grammar.maxDigits;
export const MAX_SYMBOLS = 8;

/** Every requirement: its default, and how it is named in messages. */
const FIELDS = {
  minLength: { default: 12, label: 'minimum length' },
  maxLength: { default: 32, label: 'maximum length' },
  /** At least this many uppercase letters, digits and symbols (0 = not required). */
  minUppercase: { default: 1, label: 'uppercase letters' },
  /**
   * At least this many lowercase letters (0 = not required). Words are
   * lower case, so this only bites when capitals take most of the letters:
   * more than one capital puts whole words in capitals, and a password left
   * with too few lowercase letters is never shown.
   */
  minLowercase: { default: 0, label: 'lowercase letters' },
  minDigits: { default: 1, label: 'digits' },
  minSymbols: { default: 1, label: 'symbols' },
  /**
   * Symbols the site accepts. Separators and end marks are drawn from these.
   * The default is the bundled layout's (typing.json's defaultAllowedSymbols):
   * the defaults are built when this module loads, before startup installs a
   * catalogue, until they come into the catalogue with the presets (EP-M2.1
   * phase 5).
   */
  allowedSymbols: { default: bundled().layout.typing.defaultAllowedSymbols, label: 'allowed symbols' },
  allowSpaces: { default: true, label: 'spaces' },
  separator: { default: 'auto' as Separator, label: 'separator' },
  /** Lead with a number even when digits are not required (cheap extra strength). */
  includeNumber: { default: true, label: 'include a number' },
  /** Minimum entropy in bits, assuming the attacker knows exactly how this tool works. */
  targetBits: { default: 40, label: 'strength target' },
  /**
   * The shortest sentence that still meets the target: each shape's length
   * window is cut from the top to the fewest characters at which its count
   * reaches 2^targetBits (at a target the first length already reaches, one
   * length). Off, the whole range counts and the strongest short plan wins.
   */
  shortest: { default: false, label: 'shortest that meets the target' },
  comfort: { default: 'balanced' as Comfort, label: 'typing comfort' },
  /** Minimum swaps (symbol swaps or misspellings) per password, 0-3, applied whenever the letters allow. */
  twists: { default: 2, label: 'minimum swaps' },
  /** Words typed as a single capital letter ("brings" -> "B"), 0-3. */
  initials: { default: 0, label: 'capital initials' },
  /** Words typed as two letters, first and last consonant ("gently" -> "gy"), 0-3. */
  shorthand: { default: 0, label: 'two-letter words' },
  /** Nouns replaced by made-up words of at most two key rolls ("ertdfg"), 0-3. */
  madeUp: { default: 0, label: 'made-up nouns' },
  /** Attach numbers and small-word initials to the next word ("5ls", "Fp33z"). */
  glue: { default: false, label: 'glue' },
  /**
   * Never pick a symbol the pinky must stretch more than one key to reach
   * ("! - _ = + ) | ~" ...) for twists, closing marks or the automatic
   * separator. A separator the user picks explicitly is still honoured.
   */
  avoidPinkyStretch: { default: true, label: 'avoid pinky stretches' },
  /**
   * Keep every Shift stroke within one hand's reach: never pick a shifted
   * symbol more than four keys from both Shift keys ("$ % ^ & *") for
   * twists, closing marks or the automatic separator, and put the opening
   * capital on a word whose first letter is in reach (not T G B Y H N U J I)
   * when the sentence has one.
   */
  shiftReach: { default: false, label: 'keep Shift within reach' },
  /**
   * Deliberate swaps for typing ease: a word with a same-finger jump or a
   * long reach is typed with one fixed misspelling that removes it ("wise"
   * -> "wyse"; see ease.ts). A fixed rule that comes with the word, so it
   * adds no bits and nothing to remember. On by default: measured at the
   * defaults it makes passwords a little easier to type and costs nothing
   * on strength or memorability (docs/decisions.md has the figures).
   */
  easeSwaps: { default: true, label: 'deliberate swaps' },
  count: { default: 5, label: 'number of suggestions' },
};

export type Requirements = { [K in keyof typeof FIELDS]: (typeof FIELDS)[K]['default'] };

const column = (of: 'default' | 'label') => Object.fromEntries(Object.entries(FIELDS).map(([key, field]) => [key, field[of]]));
export const DEFAULT_REQUIREMENTS = column('default') as Requirements;
/** How each field is named in messages. */
export const FIELD_LABELS = column('label') as Record<keyof Requirements, string>;

export class RequirementsError extends Error {}

export const isSymbol = (c: string) => /[^A-Za-z0-9\s]/.test(c);

/** The allowed symbols the tool can use: each once, keyboard symbols only. */
export function allowedSymbolSet(req: Pick<Requirements, 'allowedSymbols'>): string[] {
  return [...new Set(req.allowedSymbols)].filter((c) => isSymbol(c) && lookupKey(c));
}

/**
 * Characters in the allowed-symbols field the tool will never use: letters
 * and digits (always allowed anyway), spaces (the Spaces box says that) and
 * symbols not on a standard keyboard. Not a problem, but worth saying.
 */
export function ignoredSymbols(allowedSymbols: string): string[] {
  return [...new Set(allowedSymbols)].filter((c) => !isSymbol(c) || !lookupKey(c));
}

/** Why a separator cannot be used, or undefined when it can. 'auto' and '' (none) always can. */
export function separatorProblem(separator: string, req: Pick<Requirements, 'allowSpaces' | 'allowedSymbols'>): string | undefined {
  if (separator === 'auto' || separator === '') return undefined;
  if ([...separator].length !== 1) return 'The separator must be a single character.';
  if (separator === ' ') return req.allowSpaces ? undefined : 'Space is chosen as the separator, but spaces are not allowed.';
  if (!isSymbol(separator)) return 'The separator must be a symbol or a space, not a letter or digit.';
  if (!lookupKey(separator)) return `"${separator}" is not on a standard keyboard.`;
  if (![...req.allowedSymbols].includes(separator)) return `"${separator}" is chosen as the separator, but it is not an allowed symbol.`;
  return undefined;
}

export const countUpper = (text: string) => text.replace(/[^A-Z]/g, '').length;
export const countLower = (text: string) => text.replace(/[^a-z]/g, '').length;
export const countDigits = (text: string) => text.replace(/[^0-9]/g, '').length;
export const countSymbols = (text: string) => [...text].filter(isSymbol).length;

export type CountKey = 'minUppercase' | 'minLowercase' | 'minDigits' | 'minSymbols';

/** The "must contain" counts, in form order: the field, its label, one of what it counts, its most, and the count in a text. */
export const MUST_CONTAIN: readonly { key: CountKey; label: string; one: string; max: number; count: (text: string) => number }[] = [
  { key: 'minUppercase', label: capitalise(FIELD_LABELS.minUppercase), one: 'uppercase letter', max: MAX_UPPERCASE, count: countUpper },
  { key: 'minLowercase', label: capitalise(FIELD_LABELS.minLowercase), one: 'lowercase letter', max: MAX_LOWERCASE, count: countLower },
  { key: 'minDigits', label: capitalise(FIELD_LABELS.minDigits), one: 'digit', max: MAX_DIGITS, count: countDigits },
  { key: 'minSymbols', label: capitalise(FIELD_LABELS.minSymbols), one: 'symbol', max: MAX_SYMBOLS, count: countSymbols },
];

/**
 * Which kind of contradiction, so a front end can word it its own way (the
 * CLI names flags and config keys, not form fields) without matching the
 * message text.
 */
export type RuleProblemCode =
  /** One field holds a value outside what it can be. */
  | 'range'
  /** The minimum length is above the maximum. */
  | 'min-above-max'
  /** The required uppercase and lowercase letters, digits and symbols together need more characters than the maximum. */
  | 'counts-exceed-max'
  /** A symbol is required but no keyboard symbol is allowed. */
  | 'symbols-none-allowed'
  /** The chosen separator is a space or symbol the rules do not allow. */
  | 'separator-not-allowed'
  /** The chosen separator could never be one: a letter, a digit, more than one character, off the keyboard. */
  | 'separator-invalid';

export interface RuleProblem {
  code: RuleProblemCode;
  /** The fields at fault; the message belongs beside the first. */
  fields: (keyof Requirements)[];
  message: string;
}

const whole = (n: unknown, lo: number, hi: number) => typeof n === 'number' && Number.isInteger(n) && n >= lo && n <= hi;

/** Every contradiction in these requirements, in form order. Empty when they can be submitted. */
export function ruleProblems(req: Requirements): RuleProblem[] {
  const out: RuleProblem[] = [];
  const add = (code: RuleProblemCode, message: string, ...fields: (keyof Requirements)[]) => out.push({ code, fields, message });
  /** Whether a field is a whole number in its range; when not, the problem that says so, the field named as `subject`. */
  const inRange = (key: keyof Requirements, lo: number, hi: number, subject = capitalise(FIELD_LABELS[key])) => {
    const ok = whole(req[key], lo, hi);
    if (!ok) add('range', `${subject} must be a whole number from ${lo} to ${hi}.`, key);
    return ok;
  };

  // Length.
  const minOk = inRange('minLength', MIN_LENGTH, MAX_LENGTH, `The ${FIELD_LABELS.minLength}`);
  const maxOk = inRange('maxLength', MIN_LENGTH, MAX_LENGTH, `The ${FIELD_LABELS.maxLength}`);
  if (minOk && maxOk && req.minLength > req.maxLength) {
    add('min-above-max', `The minimum length (${req.minLength}) is above the maximum (${req.maxLength}).`, 'minLength', 'maxLength');
  }

  // Must contain: each count in range (the first that is not is the one named), and together within the maximum (one character can meet only one of them).
  if (MUST_CONTAIN.every(({ key, max }) => inRange(key, 0, max)) && maxOk) {
    const needed = MUST_CONTAIN.filter(({ key }) => req[key] > 0);
    const sum = needed.reduce((n, { key }) => n + req[key], 0);
    if (sum > req.maxLength) {
      add('counts-exceed-max', `${needed.map(({ key, one }) => plural(req[key], one)).join(' + ')} need at least ${sum} characters, more than the maximum of ${req.maxLength}.`, 'maxLength', ...needed.map(({ key }) => key));
    }
  }

  // Site allows: required symbols need at least one the tool can type.
  if (typeof req.allowedSymbols !== 'string') add('range', `The ${FIELD_LABELS.allowedSymbols} must be text.`, 'allowedSymbols');
  else if (whole(req.minSymbols, 1, MAX_SYMBOLS) && allowedSymbolSet(req).length === 0) {
    const listed = req.allowedSymbols.trim() ? ` (none of ${req.allowedSymbols.trim()} is a keyboard symbol)` : '';
    add(
      'symbols-none-allowed',
      `${req.minSymbols === 1 ? 'A symbol is' : `${req.minSymbols} symbols are`} required, but no symbols are allowed${listed}. ` +
        `List the symbols the site accepts, or untick ${capitalise(FIELD_LABELS.minSymbols)} under Must contain.`,
      'allowedSymbols',
      'minSymbols',
    );
  }

  // Strength and comfort.
  if (!(typeof req.targetBits === 'number' && req.targetBits >= 0 && req.targetBits <= MAX_TARGET_BITS)) {
    add('range', `The ${FIELD_LABELS.targetBits} must be from 0 to ${MAX_TARGET_BITS} bits.`, 'targetBits');
  }
  if (!comforts().includes(req.comfort)) add('range', `${capitalise(FIELD_LABELS.comfort)} must be ${wordList(comforts())}.`, 'comfort');

  // Style.
  if (typeof req.separator !== 'string') add('separator-invalid', `The ${FIELD_LABELS.separator} must be text.`, 'separator');
  else if (typeof req.allowedSymbols === 'string') {
    const problem = separatorProblem(req.separator, req);
    const notAllowed = /not allowed|not an allowed/.test(problem ?? '');
    if (problem) add(notAllowed ? 'separator-not-allowed' : 'separator-invalid', notAllowed ? `${problem} Choose Auto to use one the site allows.` : problem, 'separator');
  }
  for (const [key, max] of [['initials', MAX_INITIALS], ['shorthand', MAX_SHORTHAND], ['madeUp', MAX_MADE_UP], ['twists', MAX_TWISTS]] as const) inRange(key, 0, max);
  inRange('count', MIN_COUNT, MAX_COUNT, `The ${FIELD_LABELS.count}`);
  return out;
}

/** Throws the first problem, for the engine: it never plans from a contradiction. */
export function validate(req: Requirements): void {
  const [first] = ruleProblems(req);
  if (first) throw new RequirementsError(first.message);
}

export interface CheckContext {
  separator: string;
  endSymbol: string;
  /** Overrides for how the uppercase, digit and symbol rules were met. */
  uppercaseHow?: string;
  digitsHow?: string;
  symbolsHow?: string;
}

/** What every password is checked against before it is shown: each rule, whether it is met, and how. */
export function checkRequirements(password: string, req: Requirements, ctx?: CheckContext): RequirementCheck[] {
  const allowed = new Set(req.allowedSymbols);
  const symbols = [...password].filter(isSymbol);
  const len = [...password].length;
  const rank = commonRank(password);
  /** How each "must contain" rule was met by the `n` it counts: as fitting says it did it, else the usual way. */
  const how: Record<CountKey, (n: number) => string> = {
    minUppercase: (n) => ctx?.uppercaseHow ?? (req.minUppercase === 1 ? 'one word starts with a capital, one Shift press, like the start of a sentence' : `${n} capitals from writing ${n > 8 ? 'whole words' : 'a whole word'} in capitals: hold Shift once, no back-and-forth`),
    minLowercase: (n) => `${plural(n, 'lowercase letter')}: the words not in capitals`,
    minDigits: () => ctx?.digitsHow ?? (req.minDigits === 1 ? 'a number counts something in the sentence' : `a ${req.minDigits}-digit number counts something in the sentence`),
    minSymbols: (n) => [ctx && isSymbol(ctx.separator) ? `words are separated by "${ctx.separator}"` : '', ctx?.symbolsHow ?? '', ctx?.endSymbol ? `the sentence ends with "${ctx.endSymbol}"` : ''].filter(Boolean).join(' and ') || `uses ${n} symbols`,
  };
  return [
    { rule: `${req.minLength}-${req.maxLength} characters`, met: len >= req.minLength && len <= req.maxLength, how: `${len} characters` },
    {
      rule: 'Only allowed symbols',
      met: symbols.every((c) => allowed.has(c)) && (req.allowSpaces || !password.includes(' ')),
      how: symbols.length ? `uses ${[...new Set(symbols)].map((c) => `"${c}"`).join(' ')}` : 'no symbols used',
    },
    ...MUST_CONTAIN.filter(({ key }) => req[key] > 0).map(({ key, one, count }) => {
      const n = count(password);
      return { rule: req[key] === 1 ? capitalise(one) : `At least ${req[key]} ${one}s`, met: n >= req[key], how: how[key](n) };
    }),
    {
      rule: 'Not a common password',
      met: rank === undefined,
      how: rank === undefined ? `not one of the ${commonPasswordCount().toLocaleString('en')} most common passwords` : commonPasswordProblem(rank),
    },
  ];
}
