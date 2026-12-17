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
import { andEach, capitalise } from './text';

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

/**
 * Why a separator cannot be used, and whether the rules rule it out (`allowed` false: a space or symbol they do not
 * allow) or it could never be one; undefined when it can be used. 'auto' and '' (none) always can.
 */
function separatorIssue(separator: string, req: Pick<Requirements, 'allowSpaces' | 'allowedSymbols'>): { message: string; notAllowed: boolean } | undefined {
  if (separator === 'auto' || separator === '') return undefined;
  if ([...separator].length !== 1) return { message: plain('core.separator.notOneCharacter'), notAllowed: false };
  if (separator === ' ') return req.allowSpaces ? undefined : { message: plain('core.separator.spaceNotAllowed'), notAllowed: true };
  if (!isSymbol(separator)) return { message: plain('core.separator.notSymbol'), notAllowed: false };
  if (!lookupKey(separator)) return { message: plain('core.separator.offKeyboard', { separator }), notAllowed: false };
  if (![...req.allowedSymbols].includes(separator)) return { message: plain('core.separator.notAllowed', { separator }), notAllowed: true };
  return undefined;
}

/** Why a separator cannot be used, or undefined when it can. 'auto' and '' (none) always can. */
export const separatorProblem = (separator: string, req: Pick<Requirements, 'allowSpaces' | 'allowedSymbols'>): string | undefined => separatorIssue(separator, req)?.message;

export const countUpper = (text: string) => text.replace(/[^A-Z]/g, '').length;
export const countLower = (text: string) => text.replace(/[^a-z]/g, '').length;
export const countDigits = (text: string) => text.replace(/[^0-9]/g, '').length;
export const countSymbols = (text: string) => [...text].filter(isSymbol).length;

export type CountKey = 'minUppercase' | 'minLowercase' | 'minDigits' | 'minSymbols';

export interface MustContain {
  key: CountKey;
  label: string;
  max: number;
  count: (text: string) => number;
}

/**
 * A count of what a "must contain" field counts, as a message says it, by
 * the field: `count` "3 uppercase letters" (or "1 uppercase letter"), `a`
 * "an uppercase letter" for one and "3 uppercase letters" for more, `rule`
 * the check's "Uppercase letter" or "At least 3 uppercase letters",
 * `atMost` the fix "require at most 1 uppercase letter" (or "require no
 * uppercase letters").
 */
export const countWords = (key: CountKey, form: 'count' | 'a' | 'rule' | 'atMost', n: number): string => plain(`core.kind.${key}.${form}`, { n });

/** The "must contain" counts, in form order: the field, its label, its most, and the count in a text. */
export const mustContain = (): readonly MustContain[] =>
  derived('validation.mustContain', (c) => {
    const labels = fieldLabels();
    const { maxUppercase, maxLowercase, maxSymbols } = c.shared.limits;
    return [
      { key: 'minUppercase', label: capitalise(labels.minUppercase), max: maxUppercase, count: countUpper },
      { key: 'minLowercase', label: capitalise(labels.minLowercase), max: maxLowercase, count: countLower },
      { key: 'minDigits', label: capitalise(labels.minDigits), max: c.language.grammar.maxDigits, count: countDigits },
      { key: 'minSymbols', label: capitalise(labels.minSymbols), max: maxSymbols, count: countSymbols },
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
  /** Whether a field is a whole number in its range; when not, the problem that says so, the field named by its label or, with `the`, as "the" label. */
  const inRange = (key: keyof Requirements, lo: number, hi: number, the = false) => {
    const ok = whole(req[key], lo, hi);
    if (!ok) add('range', the ? plain('core.rules.rangeThe', { label: labels[key], lo, hi }) : plain('core.rules.range', { label: capitalise(labels[key]), lo, hi }), key);
    return ok;
  };

  // Length.
  const minOk = inRange('minLength', L.minLength, L.maxLength, true);
  const maxOk = inRange('maxLength', L.minLength, L.maxLength, true);
  if (minOk && maxOk && req.minLength > req.maxLength) {
    add('min-above-max', plain('core.rules.minAboveMax', { min: req.minLength, max: req.maxLength }), 'minLength', 'maxLength');
  }

  // Must contain: each count in range (the first that is not is the one named), and together within the maximum (one character can meet only one of them).
  if (must.every(({ key, max }) => inRange(key, 0, max)) && maxOk) {
    const needed = must.filter(({ key }) => req[key] > 0);
    const sum = needed.reduce((n, { key }) => n + req[key], 0);
    if (sum > req.maxLength) {
      add('counts-exceed-max', plain('core.rules.countsExceedMax', { counts: needed.map(({ key }) => countWords(key, 'count', req[key])).join(' + '), sum, max: req.maxLength }), 'maxLength', ...needed.map(({ key }) => key));
    }
  }

  // Site allows: required symbols need at least one the tool can type.
  if (typeof req.allowedSymbols !== 'string') add('range', plain('core.rules.notText', { label: labels.allowedSymbols }), 'allowedSymbols');
  else if (whole(req.minSymbols, 1, L.maxSymbols) && allowedSymbolSet(req).length === 0) {
    const listed = req.allowedSymbols.trim();
    const params = { n: req.minSymbols, label: capitalise(labels.minSymbols), symbols: listed };
    add('symbols-none-allowed', plain(listed ? 'core.rules.symbolsNoneAllowedListed' : 'core.rules.symbolsNoneAllowed', params), 'allowedSymbols', 'minSymbols');
  }

  // Strength and comfort.
  if (!(typeof req.targetBits === 'number' && req.targetBits >= 0 && req.targetBits <= L.maxTargetBits)) {
    add('range', plain('core.rules.targetBits', { label: labels.targetBits, max: L.maxTargetBits }), 'targetBits');
  }
  if (!comforts().includes(req.comfort)) add('range', plain('core.rules.comfort', { label: capitalise(labels.comfort), comforts: comforts() }), 'comfort');

  // Style.
  if (typeof req.separator !== 'string') add('separator-invalid', plain('core.rules.notText', { label: labels.separator }), 'separator');
  else if (typeof req.allowedSymbols === 'string') {
    const issue = separatorIssue(req.separator, req);
    if (issue) add(issue.notAllowed ? 'separator-not-allowed' : 'separator-invalid', issue.notAllowed ? plain('core.separator.chooseAuto', { problem: issue.message }) : issue.message, 'separator');
  }
  for (const [key, max] of [['initials', L.maxInitials], ['shorthand', L.maxShorthand], ['madeUp', L.maxMadeUp], ['twists', L.maxTwists]] as const) inRange(key, 0, max);
  inRange('count', L.minCount, L.maxCount, true);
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
    minUppercase: (n) => ctx?.uppercaseHow ?? (req.minUppercase === 1 ? plain('core.check.upper.one') : plain(n > 8 ? 'core.check.upper.words' : 'core.check.upper.word', { n })),
    minLowercase: (n) => plain('core.check.lower', { n }),
    minDigits: () => ctx?.digitsHow ?? (req.minDigits === 1 ? plain('core.check.digits.one') : plain('core.check.digits.many', { n: req.minDigits })),
    minSymbols: (n) => {
      const ways = [ctx && isSymbol(ctx.separator) ? plain('core.check.symbols.separator', { separator: ctx.separator }) : '', ctx?.symbolsHow ?? '', ctx?.endSymbol ? plain('core.check.symbols.end', { symbol: ctx.endSymbol }) : ''].filter(Boolean);
      return ways.length ? andEach(ways) : plain('core.check.symbols.count', { n });
    },
  };
  return [
    { rule: plain('core.check.length.rule', { min: req.minLength, max: req.maxLength }), met: len >= req.minLength && len <= req.maxLength, how: plain('core.check.length.how', { n: len }) },
    {
      rule: plain('core.check.allowed.rule'),
      met: symbols.every((c) => allowed.has(c)) && (req.allowSpaces || !password.includes(' ')),
      how: symbols.length ? plain('core.check.allowed.uses', { symbols: [...new Set(symbols)].map((c) => plain('core.text.quote', { text: c })).join(' ') }) : plain('core.check.allowed.none'),
    },
    ...mustContain().filter(({ key }) => req[key] > 0).map(({ key, count }) => {
      const n = count(password);
      return { rule: countWords(key, 'rule', req[key]), met: n >= req[key], how: how[key](n) };
    }),
    {
      rule: plain('core.check.common.rule'),
      met: rank === undefined,
      how: rank === undefined ? plain('core.check.common.notOne', { count: commonPasswordCount() }) : commonPasswordProblem(rank),
    },
  ];
}
