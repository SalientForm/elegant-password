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

import { catalog, derived, limits } from './catalog';
import type { Catalog } from './catalog';
import { REQUIREMENT_KEYS } from '../catalog/schema';
import { commonPasswordCount, commonPasswordProblem, commonRank } from './common';
import { comforts, type Comfort } from './grammar';
import { lookupKey } from './keyboard';
import { plain } from './messages';
import { capitalise, plural, wordList } from './text';

/** The requirement fields, in the form's order: the code reads each one. */
export { REQUIREMENT_KEYS };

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

/**
 * A site's rules and how the user likes passwords made: every requirement
 * field. Their defaults and labels are the catalogue's (presets.json's
 * requirementFields, in this order); what each means is here.
 */
export interface Requirements {
  minLength: number;
  maxLength: number;
  /** At least this many uppercase letters, digits and symbols (0 = not required). */
  minUppercase: number;
  /**
   * At least this many lowercase letters (0 = not required). Words are
   * lower case, so this only bites when capitals take most of the letters:
   * more than one capital puts whole words in capitals, and a password left
   * with too few lowercase letters is never shown.
   */
  minLowercase: number;
  minDigits: number;
  minSymbols: number;
  /** Symbols the site accepts. Separators and end marks are drawn from these. */
  allowedSymbols: string;
  allowSpaces: boolean;
  separator: Separator;
  /** Lead with a number even when digits are not required (cheap extra strength). */
  includeNumber: boolean;
  /** Minimum entropy in bits, assuming the attacker knows exactly how this tool works. */
  targetBits: number;
  /**
   * The shortest sentence that still meets the target: each shape's length
   * window is cut from the top to the fewest characters at which its count
   * reaches 2^targetBits (at a target the first length already reaches, one
   * length). Off, the whole range counts and the strongest short plan wins.
   */
  shortest: boolean;
  comfort: Comfort;
  /** Minimum swaps (symbol swaps or misspellings) per password, 0-3, applied whenever the letters allow. */
  twists: number;
  /** Words typed as a single capital letter ("brings" -> "B"), 0-3. */
  initials: number;
  /** Words typed as two letters, first and last consonant ("gently" -> "gy"), 0-3. */
  shorthand: number;
  /** Nouns replaced by made-up words of at most two key rolls ("ertdfg"), 0-3. */
  madeUp: number;
  /** Attach numbers and small-word initials to the next word ("5ls", "Fp33z"). */
  glue: boolean;
  /**
   * Never pick a symbol the pinky must stretch more than one key to reach
   * ("! - _ = + ) | ~" ...) for twists, closing marks or the automatic
   * separator. A separator the user picks explicitly is still honoured.
   */
  avoidPinkyStretch: boolean;
  /**
   * Keep every Shift stroke within one hand's reach: never pick a shifted
   * symbol more than four keys from both Shift keys ("$ % ^ & *") for
   * twists, closing marks or the automatic separator, and put the opening
   * capital on a word whose first letter is in reach (not T G B Y H N U J I)
   * when the sentence has one.
   */
  shiftReach: boolean;
  /**
   * Deliberate swaps for typing ease: a word with a same-finger jump or a
   * long reach is typed with one fixed misspelling that removes it ("wise"
   * -> "wyse"; see ease.ts). A fixed rule that comes with the word, so it
   * adds no bits and nothing to remember. On by default: measured at the
   * defaults it makes passwords a little easier to type and costs nothing
   * on strength or memorability (docs/decisions.md has the figures).
   */
  easeSwaps: boolean;
  count: number;
}

/** Symbols as presets.json writes them: as they are, or the layout's (every symbol on it, or those a site is taken to accept when it says nothing). */
export const symbolsIn = (c: Catalog, symbols: string | { readonly layout: 'allSymbols' | 'defaultAllowedSymbols' }): string => (typeof symbols === 'string' ? symbols : c.layout.typing[symbols.layout]);

/**
 * The most digits a rule may require: the most a number the tool draws has
 * (grammar.json's maxDigits), since every number that long is built.
 */
export const maxDigits = () => catalog().language.grammar.maxDigits;

/**
 * The longest hint the engine makes, and so the longest any part of the
 * tool takes back (the library's scorePassword, the stored cards): the
 * sentence at its cap and what fitting adds to it. Without padding that is
 * a leading number, a number for the digit rule (maxDigits and a space
 * each) and made-up nouns longer than the nouns they stand for, a few dozen
 * characters. Padding comes only when every word is typed whole, and then
 * all it adds is typed in the password too (at most maxLength characters,
 * one at least a piece) with a space before each piece in the hint: at most
 * twice maxLength. A 512-character sentence of one word and punctuation,
 * padded to 128, makes a hint of some 655.
 */
export const maxMadeHintLength = () => limits().maxHintLength + 2 * limits().maxLength;

/** Every requirement at its default (presets.json), the default allowed symbols the layout's. */
export const defaultRequirements = (): Readonly<Requirements> =>
  derived('validation.defaultRequirements', (c) =>
    Object.freeze(Object.fromEntries(Object.entries(c.shared.presets.requirementFields).map(([key, f]) => [key, key === 'allowedSymbols' ? symbolsIn(c, f.default as never) : f.default])) as unknown as Requirements),
  );

/** How each field is named in messages. */
export const fieldLabels = (): Readonly<Record<keyof Requirements, string>> =>
  derived('validation.fieldLabels', (c) => Object.fromEntries(Object.entries(c.shared.presets.requirementFields).map(([key, f]) => [key, plain(f.label)])) as Record<keyof Requirements, string>);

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

export interface MustContain {
  key: CountKey;
  label: string;
  /** One of what it counts: "uppercase letter". */
  one: string;
  max: number;
  count: (text: string) => number;
}

/** The "must contain" counts, in form order: the field, its label, one of what it counts, its most, and the count in a text. */
export const mustContain = (): readonly MustContain[] =>
  derived('validation.mustContain', (c) => {
    const labels = fieldLabels();
    const { maxUppercase, maxLowercase, maxSymbols } = c.shared.limits;
    return [
      { key: 'minUppercase', label: capitalise(labels.minUppercase), one: 'uppercase letter', max: maxUppercase, count: countUpper },
      { key: 'minLowercase', label: capitalise(labels.minLowercase), one: 'lowercase letter', max: maxLowercase, count: countLower },
      { key: 'minDigits', label: capitalise(labels.minDigits), one: 'digit', max: c.language.grammar.maxDigits, count: countDigits },
      { key: 'minSymbols', label: capitalise(labels.minSymbols), one: 'symbol', max: maxSymbols, count: countSymbols },
    ];
  });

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
  const L = limits();
  const labels = fieldLabels();
  const must = mustContain();
  const add = (code: RuleProblemCode, message: string, ...fields: (keyof Requirements)[]) => out.push({ code, fields, message });
  /** Whether a field is a whole number in its range; when not, the problem that says so, the field named as `subject`. */
  const inRange = (key: keyof Requirements, lo: number, hi: number, subject = capitalise(labels[key])) => {
    const ok = whole(req[key], lo, hi);
    if (!ok) add('range', `${subject} must be a whole number from ${lo} to ${hi}.`, key);
    return ok;
  };

  // Length.
  const minOk = inRange('minLength', L.minLength, L.maxLength, `The ${labels.minLength}`);
  const maxOk = inRange('maxLength', L.minLength, L.maxLength, `The ${labels.maxLength}`);
  if (minOk && maxOk && req.minLength > req.maxLength) {
    add('min-above-max', `The minimum length (${req.minLength}) is above the maximum (${req.maxLength}).`, 'minLength', 'maxLength');
  }

  // Must contain: each count in range (the first that is not is the one named), and together within the maximum (one character can meet only one of them).
  if (must.every(({ key, max }) => inRange(key, 0, max)) && maxOk) {
    const needed = must.filter(({ key }) => req[key] > 0);
    const sum = needed.reduce((n, { key }) => n + req[key], 0);
    if (sum > req.maxLength) {
      add('counts-exceed-max', `${needed.map(({ key, one }) => plural(req[key], one)).join(' + ')} need at least ${sum} characters, more than the maximum of ${req.maxLength}.`, 'maxLength', ...needed.map(({ key }) => key));
    }
  }

  // Site allows: required symbols need at least one the tool can type.
  if (typeof req.allowedSymbols !== 'string') add('range', `The ${labels.allowedSymbols} must be text.`, 'allowedSymbols');
  else if (whole(req.minSymbols, 1, L.maxSymbols) && allowedSymbolSet(req).length === 0) {
    const listed = req.allowedSymbols.trim() ? ` (none of ${req.allowedSymbols.trim()} is a keyboard symbol)` : '';
    add(
      'symbols-none-allowed',
      `${req.minSymbols === 1 ? 'A symbol is' : `${req.minSymbols} symbols are`} required, but no symbols are allowed${listed}. ` +
        `List the symbols the site accepts, or untick ${capitalise(labels.minSymbols)} under Must contain.`,
      'allowedSymbols',
      'minSymbols',
    );
  }

  // Strength and comfort.
  if (!(typeof req.targetBits === 'number' && req.targetBits >= 0 && req.targetBits <= L.maxTargetBits)) {
    add('range', `The ${labels.targetBits} must be from 0 to ${L.maxTargetBits} bits.`, 'targetBits');
  }
  if (!comforts().includes(req.comfort)) add('range', `${capitalise(labels.comfort)} must be ${wordList(comforts())}.`, 'comfort');

  // Style.
  if (typeof req.separator !== 'string') add('separator-invalid', `The ${labels.separator} must be text.`, 'separator');
  else if (typeof req.allowedSymbols === 'string') {
    const problem = separatorProblem(req.separator, req);
    const notAllowed = /not allowed|not an allowed/.test(problem ?? '');
    if (problem) add(notAllowed ? 'separator-not-allowed' : 'separator-invalid', notAllowed ? `${problem} Choose Auto to use one the site allows.` : problem, 'separator');
  }
  for (const [key, max] of [['initials', L.maxInitials], ['shorthand', L.maxShorthand], ['madeUp', L.maxMadeUp], ['twists', L.maxTwists]] as const) inRange(key, 0, max);
  inRange('count', L.minCount, L.maxCount, `The ${labels.count}`);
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
    ...mustContain().filter(({ key }) => req[key] > 0).map(({ key, one, count }) => {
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
