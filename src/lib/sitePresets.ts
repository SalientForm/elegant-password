// One-tap rule sets for common sign-up forms. A preset is only the site's
// rules (length, required classes, allowed symbols, spaces): strength,
// typing comfort, style and swaps are the user's own and stay as they are.
// The patterns are generic and labelled as such; no preset claims to be a
// particular company's current rules.

import { RULE_KEYS } from '../catalog/schema';
import { derived } from './catalog';
import { allowedSymbolSet, defaultRequirements, separatorProblem, separatorsFor, type Requirements } from './generate';
import { plain } from './messages';
import { fieldLabels, mustContain, symbolsIn } from './validation';

/** The fields that describe what a site accepts, as opposed to how the user likes passwords made (the code's: a preset sets them). */
export { RULE_KEYS };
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

const lengths = (r: RuleFields) => `${r.minLength}-${r.maxLength}`;

/**
 * The site presets (presets.json), each rule it leaves out the default's,
 * its symbols the layout's where it names them, `{lengths}` in its words
 * its length range. The first states no rules: it is the defaults.
 */
export const sitePresets = (): readonly SitePreset[] =>
  derived('sitePresets.presets', (c) => {
    const typical = rulesOf(defaultRequirements());
    return c.shared.presets.sitePresets.map((p) => {
      const { allowedSymbols, ...stated } = p.rules;
      const rules: RuleFields = { ...typical, ...stated, ...(allowedSymbols === undefined ? {} : { allowedSymbols: symbolsIn(c, allowedSymbols) }) };
      return { id: p.id, aliases: p.aliases, label: plain(p.label), note: plain(p.note, { lengths: lengths(rules) }), hint: plain(p.hint, { lengths: lengths(rules) }), rules };
    });
  });

/** The preset whose rules are the defaults, first in the list: what tep's questions and pasted rules start from. */
export const defaultSitePreset = (): SitePreset => sitePresets()[0]!;

/** The requirements with these rules in place; every other setting untouched. */
export const withRules = (req: Requirements, rules: Partial<RuleFields>): Requirements => ({ ...req, ...rules });

export interface Settled {
  req: Requirements;
  /** Each fix made, in a few words ("maximum raised to 40 to fit"), for the form to say. */
  notes: string[];
}

const shown = (separator: string) => (separator === ' ' ? plain('core.separator.aSpace') : separator === '' ? plain('core.separator.none') : plain('core.text.quote', { text: separator }));

/** What Auto uses under these rules: one separator, or a symbol drawn at random from several. */
const shownAuto = (choices: readonly string[]) => (choices.length > 1 ? plain('core.separator.drawnFrom', { symbols: choices.map(shown).join(' ') }) : shown(choices[0]!));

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
  const labels = fieldLabels();
  for (const { key, max } of mustContain()) {
    if (next[key] > max) {
      next[key] = max;
      notes.push(plain('core.settle.capped', { label: labels[key], max }));
    }
  }
  if (next.minLength > next.maxLength) {
    if (!stated.has('maxLength')) {
      next.maxLength = next.minLength;
      notes.push(plain('core.settle.maxRaised', { n: next.maxLength }));
    } else if (!stated.has('minLength')) {
      next.minLength = next.maxLength;
      notes.push(plain('core.settle.minLowered', { n: next.minLength }));
    }
  }
  if (next.minSymbols > 0 && allowedSymbolSet(next).length === 0) {
    if (!stated.has('allowedSymbols')) {
      next.allowedSymbols = defaultRequirements().allowedSymbols;
      notes.push(plain('core.settle.symbolsAllowed', { symbols: next.allowedSymbols }));
    } else if (!stated.has('minSymbols')) {
      next.minSymbols = 0;
      notes.push(plain('core.settle.symbolsNotRequired'));
    }
  }
  // Required characters beyond the maximum: lower the counts the rules did not set, the largest first, then raise an unstated maximum.
  const total = () => mustContain().reduce((n, { key }) => n + next[key], 0);
  for (const { key } of mustContain().filter(({ key }) => !stated.has(key)).sort((a, b) => next[b.key] - next[a.key])) {
    const over = total() - next.maxLength;
    if (over <= 0) break;
    const lowered = Math.max(0, next[key] - over);
    if (lowered === next[key]) continue;
    next[key] = lowered;
    notes.push(lowered ? plain('core.settle.lowered', { label: labels[key], n: lowered }) : plain('core.settle.notRequired', { label: labels[key] }));
  }
  if (total() > next.maxLength && !stated.has('maxLength')) {
    next.maxLength = total();
    notes.push(plain('core.settle.maxRaised', { n: next.maxLength }));
  }
  // A separator the new rules rule out becomes Automatic, which always picks one they allow.
  if (separatorProblem(next.separator, next)) {
    const was = next.separator;
    next.separator = 'auto';
    const auto = shownAuto(separatorsFor(next));
    notes.push(was === ' ' ? plain('core.settle.separatorAutoSpaces', { auto }) : plain('core.settle.separatorAuto', { auto, separator: shown(was) }));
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
export const matchingPreset = (req: RuleFields): SitePreset | undefined => sitePresets().find((p) => sameRules(p.rules, req));
