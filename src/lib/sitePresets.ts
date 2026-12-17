// One-tap rule sets for common sign-up forms. A preset is only the site's
// rules (length, required classes, allowed symbols, spaces): strength,
// typing comfort, style and swaps are the user's own and stay as they are.
// The patterns are generic and labelled as such; no preset claims to be a
// particular company's current rules.

import { allowedSymbolSet, DEFAULT_REQUIREMENTS, separatorProblem, separatorsFor, type Requirements } from './generate';
import { bundled } from './catalog';
import { FIELD_LABELS, MUST_CONTAIN } from './validation';

/** The fields that describe what a site accepts, as opposed to how the user likes passwords made. */
export const RULE_KEYS = ['minLength', 'maxLength', 'minUppercase', 'minLowercase', 'minDigits', 'minSymbols', 'allowedSymbols', 'allowSpaces'] as const;
export type RuleKey = (typeof RULE_KEYS)[number];
export type RuleFields = Pick<Requirements, RuleKey>;

export interface SitePreset {
  /** Its name in a configuration (`site`) and tep's --site. */
  id: string;
  /** Other names it is also taken by. */
  aliases: readonly string[];
  label: string;
  /** A few words under the label. */
  note: string;
  /** Where the pattern comes from, for the tooltip. */
  hint: string;
  rules: RuleFields;
}

export const rulesOf = (req: RuleFields): RuleFields => Object.fromEntries(RULE_KEYS.map((key) => [key, req[key]])) as RuleFields;

const typical = rulesOf(DEFAULT_REQUIREMENTS);
const lengths = (r: RuleFields) => `${r.minLength}-${r.maxLength}`;

/** The preset whose rules are the defaults, first in the list: what tep's questions and pasted rules start from. */
export const DEFAULT_SITE_PRESET: SitePreset = {
  id: 'typical-site',
  aliases: [],
  label: 'Typical site',
  note: `${lengths(typical)}, A + 1 + #`,
  hint: `The defaults: ${lengths(typical)} characters, an uppercase letter, a digit and a symbol, spaces allowed.`,
  rules: typical,
};

export const SITE_PRESETS: readonly SitePreset[] = [
  DEFAULT_SITE_PRESET,
  { id: 'no-spaces', aliases: [], label: 'No spaces', note: 'as typical, no spaces', hint: 'The defaults, but the site rejects spaces, as many do.', rules: { ...typical, allowSpaces: false } },
  {
    id: 'no-symbols',
    aliases: [],
    label: 'No symbols',
    note: 'letters and digits',
    hint: 'Letters and digits only ("alphanumeric"): no symbols, no spaces.',
    rules: { ...typical, minSymbols: 0, allowedSymbols: '', allowSpaces: false },
  },
  {
    id: 'short-max-16',
    aliases: [],
    label: 'Short max (16)',
    note: '8-16, !@#$%&*',
    hint: 'Common on banking and older sites: 8-16 characters, an uppercase letter, a digit and one of a narrow set of symbols, no spaces.',
    rules: { minLength: 8, maxLength: 16, minUppercase: 1, minLowercase: 0, minDigits: 1, minSymbols: 1, allowedSymbols: '!@#$%&*', allowSpaces: false },
  },
  {
    id: '8-20-few-symbols',
    aliases: [],
    label: '8-20, few symbols',
    note: 'one of !@#$%^&*',
    hint: 'A very common sign-up rule: 8-20 characters, an uppercase letter, a digit and one of the shifted number-row symbols, no spaces.',
    rules: { minLength: 8, maxLength: 20, minUppercase: 1, minLowercase: 0, minDigits: 1, minSymbols: 1, allowedSymbols: '!@#$%^&*', allowSpaces: false },
  },
  {
    id: 'nist-passphrase',
    aliases: [],
    label: 'NIST passphrase',
    note: '15-64, no must-haves',
    hint: 'NIST SP 800-63B guidance: at least 15 characters when the password is the only factor, up to at least 64, every printable symbol and the space accepted, no "must contain" rules.',
    // Every symbol of the bundled layout (typing.json's allSymbols): the presets are built when this module loads,
    // before startup installs a catalogue, until they come into the catalogue (EP-M2.1 phase 5).
    rules: { minLength: 15, maxLength: 64, minUppercase: 0, minLowercase: 0, minDigits: 0, minSymbols: 0, allowedSymbols: bundled().layout.typing.allSymbols, allowSpaces: true },
  },
];

/** The requirements with these rules in place; every other setting untouched. */
export const withRules = (req: Requirements, rules: Partial<RuleFields>): Requirements => ({ ...req, ...rules });

export interface Settled {
  req: Requirements;
  /** Each fix made, in a few words ("maximum raised to 40 to fit"), for the form to say. */
  notes: string[];
}

const shown = (separator: string) => (separator === ' ' ? 'a space' : separator === '' ? 'none' : `"${separator}"`);

/** What Auto uses under these rules: one separator, or a symbol drawn at random from several. */
const shownAuto = (choices: readonly string[]) => (choices.length > 1 ? `a symbol drawn at random from ${choices.map(shown).join(' ')}` : shown(choices[0]!));

/**
 * New site rules (from a preset or pasted text) made consistent with the
 * rest of the settings, so a tap or a paste never leaves the form in a
 * state the user did not cause. `stated` are the fields the new rules set
 * on purpose: a fix changes the other fields first, and each fix is named.
 * What the rules themselves contradict (pasted text asking for more required
 * characters than its own maximum) is left for the form to show.
 */
export function settleRules(req: Requirements, stated: ReadonlySet<keyof Requirements>): Settled {
  const next = { ...req };
  const notes: string[] = [];
  for (const { key, max } of MUST_CONTAIN) {
    if (next[key] > max) {
      next[key] = max;
      notes.push(`${FIELD_LABELS[key]} capped at ${max}`);
    }
  }
  if (next.minLength > next.maxLength) {
    if (!stated.has('maxLength')) {
      next.maxLength = next.minLength;
      notes.push(`maximum raised to ${next.maxLength} to fit`);
    } else if (!stated.has('minLength')) {
      next.minLength = next.maxLength;
      notes.push(`minimum lowered to ${next.minLength} to fit`);
    }
  }
  if (next.minSymbols > 0 && allowedSymbolSet(next).length === 0) {
    if (!stated.has('allowedSymbols')) {
      next.allowedSymbols = DEFAULT_REQUIREMENTS.allowedSymbols;
      notes.push(`symbols ${next.allowedSymbols} allowed, as none were`);
    } else if (!stated.has('minSymbols')) {
      next.minSymbols = 0;
      notes.push('symbols no longer required, as none are allowed');
    }
  }
  // Required characters beyond the maximum: lower the counts the rules did not set, the largest first, then raise an unstated maximum.
  const total = () => MUST_CONTAIN.reduce((n, { key }) => n + next[key], 0);
  for (const { key } of MUST_CONTAIN.filter(({ key }) => !stated.has(key)).sort((a, b) => next[b.key] - next[a.key])) {
    const over = total() - next.maxLength;
    if (over <= 0) break;
    const lowered = Math.max(0, next[key] - over);
    if (lowered === next[key]) continue;
    next[key] = lowered;
    notes.push(lowered ? `${FIELD_LABELS[key]} lowered to ${lowered} to fit` : `${FIELD_LABELS[key]} no longer required, to fit`);
  }
  if (total() > next.maxLength && !stated.has('maxLength')) {
    next.maxLength = total();
    notes.push(`maximum raised to ${next.maxLength} to fit`);
  }
  // A separator the new rules rule out becomes Automatic, which always picks one they allow.
  if (separatorProblem(next.separator, next)) {
    const was = next.separator;
    next.separator = 'auto';
    notes.push(`separator set to Auto (${shownAuto(separatorsFor(next))}), as ${was === ' ' ? 'spaces are' : `${shown(was)} is`} not allowed`);
  }
  return { req: next, notes };
}

/** A preset's rules in place, settled: only the separator can need a fix, as a preset sets every rule. */
export const applyPreset = (req: Requirements, rules: RuleFields): Settled => settleRules(withRules(req, rules), new Set(RULE_KEYS));

const symbolSet = (s: string) => [...new Set(s)].sort().join('');

/** Same rules, reading the allowed symbols as a set: "#@!" is "!@#". */
export function sameRules(a: RuleFields, b: RuleFields): boolean {
  return RULE_KEYS.every((k) => (k === 'allowedSymbols' ? symbolSet(a[k]) === symbolSet(b[k]) : a[k] === b[k]));
}

/** The preset these rules match exactly, if any. */
export const matchingPreset = (req: RuleFields): SitePreset | undefined => SITE_PRESETS.find((p) => sameRules(p.rules, req));
