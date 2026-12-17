// The swap manager: every kind of swap, built-in, the user's own and the
// deliberate swaps for typing ease, as swap sets of the catalogue
// (languages/<code>/swaps.json), listed, found, switched on and off, checked
// and merged here. It is the only module that reads the swap data; twists,
// ease spellings, cold scoring, the swaps panel, the config check and the
// CLI all reach swaps through it.
//
// A set is an id, a kind (what it is for: SWAP_KINDS in the catalogue's
// schema), a label and its rules, in order: seeded draws and the ease
// rule's ties depend on that order. A rule is written `from>to`, with an
// optional position for the ease set (src/catalog/swapRules.ts). The user's
// own swaps join the set of kind custom from their settings: which built-in
// swaps they switched off (by key, `a>@`) and their own { from, to } pairs.

import type { SWAP_KINDS } from '../catalog/schema';
import { parseRules, type SwapRule } from '../catalog/swapRules';
import { catalog, derived, limits } from './catalog';
import { lookupKey } from './keyboard';
import { plain } from './messages';

export type { SwapRule } from '../catalog/swapRules';

/** What a swap set is for: symbol, digit, spelling, custom or ease (the catalogue's SWAP_KINDS). */
export type SwapKind = (typeof SWAP_KINDS)[number];

/** The kinds a twist's mapping can be: a built-in set's, or the user's own. */
export type MappingKind = Exclude<SwapKind, 'ease'>;
export const MAPPING_KINDS: readonly MappingKind[] = ['symbol', 'digit', 'spelling', 'custom'];
export const isMappingKind = (x: unknown): x is MappingKind => MAPPING_KINDS.includes(x as MappingKind);

/** A swap a twist may make, with the kind of set it came from. */
export interface Mapping {
  from: string;
  to: string;
  kind: MappingKind;
}

/** A swap set, its rules read from the notation. */
export interface SwapSet {
  id: string;
  kind: SwapKind;
  /** Its heading: "Symbol swaps". */
  label: string;
  /** One of its swaps, as a card names a swap's kind: "symbol swap". */
  one: string;
  rules: readonly SwapRule[];
}

/** Every swap set of the installed catalogue, in its order. */
export const swapSets = (): readonly SwapSet[] =>
  derived('swaps.sets', (c) => c.language.swaps.sets.map((s): SwapSet => ({ id: s.id, kind: s.kind, label: plain(s.label), one: plain(s.one), rules: parseRules(s.rules) })));

/** A set by its id; throws for one the catalogue does not have. */
export function swapSet(id: string): SwapSet {
  const set = swapSets().find((s) => s.id === id);
  if (!set) throw new RangeError(`there is no swap set "${id}"`);
  return set;
}

/** A set's rules, by the set's id. */
export const rulesOf = (id: string): readonly SwapRule[] => swapSet(id).rules;

/** The built-in sets a twist draws from, each switchable in the swaps panel: every set but the user's own and the ease set. */
export const builtInSets = (): readonly (SwapSet & { kind: Exclude<MappingKind, 'custom'> })[] =>
  derived('swaps.builtInSets', () => swapSets().filter((s): s is SwapSet & { kind: Exclude<MappingKind, 'custom'> } => s.kind !== 'custom' && s.kind !== 'ease'));

/** A built-in set's rules as mappings, with the set's kind. */
export const mappingsOf = (id: string): readonly Mapping[] =>
  derived(`swaps.mappingsOf.${id}`, () => {
    const set = builtInSets().find((s) => s.id === id);
    if (!set) throw new RangeError(`there is no built-in swap set "${id}"`);
    return set.rules.map((r): Mapping => ({ from: r.from, to: r.to, kind: set.kind }));
  });

/** Every built-in mapping, set by set (64 in English: 12 symbol swaps, 18 number swaps, 34 misspellings). The same array for one catalogue. */
export const builtInMappings = (): readonly Mapping[] => derived('swaps.builtIn', () => builtInSets().flatMap((s) => mappingsOf(s.id)));

/** The rules of the deliberate swaps for typing ease, in the order ties go by (src/lib/ease.ts). */
export const easeRules = (): readonly SwapRule[] => derived('swaps.ease', () => swapSets().find((s) => s.kind === 'ease')!.rules);

/** A kind's label: the first of its sets' ("Symbol swaps", "Your mappings"). */
export const kindLabel = (kind: MappingKind): string => swapSets().find((s) => s.kind === kind)!.label;

/** One swap of a kind, as a card names it: "symbol swap", "misspelling". */
export const kindOne = (kind: MappingKind): string => swapSets().find((s) => s.kind === kind)!.one;

/** A swap's key, as `swaps.off` and the stored settings name it: "a>@". */
export const mappingKey = (m: Pick<Mapping, 'from' | 'to'>) => `${m.from}>${m.to}`;

/** The symbols each length tag may start with, in order of preference. */
export const tagSymbols = (): { readonly total: readonly string[]; readonly factor: readonly string[] } => catalog().language.swaps.tagSymbols;

/** The closing marks a sentence's plan prefers, in order. */
export const endPreference = (): readonly string[] => catalog().language.swaps.endPreference;

// ---------------------------------------------------------------- the user's own


/**
 * Reason a custom mapping is unusable, or undefined if it is fine. The
 * output may only use lowercase letters, digits and keyboard symbols: a
 * capital in the middle of a word would make the case alternate, which the
 * typing model never allows, and it would be silently skipped anyway.
 */
export function validateMapping(from: string, to: string): string | undefined {
  // The most characters either side may have (limits.json's maxMappingLength): Replace is 1 to that many lowercase letters, With at most that many characters.
  const most = limits().maxMappingLength;
  if (!/^[a-z]+$/.test(from) || from.length > most) return plain('core.swaps.custom.from', { most });
  if (to.length > most) return plain('core.swaps.custom.toLong', { most });
  if (to === from) return plain('core.swaps.custom.same');
  for (const c of to) {
    if (c === ' ') return plain('core.swaps.custom.space');
    if (/[A-Z]/.test(c)) return plain('core.swaps.custom.capital');
    if (!lookupKey(c)) return plain('core.swaps.custom.offKeyboard', { symbol: c });
  }
  return undefined;
}

/** Which swaps are on: the built-in ones the user switched off, and the user's own. The web app keeps them in localStorage (src/state/configStore.ts), the CLI in its config file. */
export interface MappingSettings {
  /** Keys (see mappingKey) of built-in mappings the user switched off. */
  disabled: string[];
  custom: { from: string; to: string }[];
}

export const DEFAULT_MAPPING_SETTINGS: MappingSettings = { disabled: [], custom: [] };

/** True when `key` ("a>@") names a built-in mapping. */
export const isBuiltInKey = (key: string): boolean => derived('swaps.builtInKeys', () => new Set(builtInMappings().map(mappingKey))).has(key);

export interface MappingProblem {
  /** Where in the settings: ['disabled', 2] or ['custom', 0]. */
  path: ['disabled' | 'custom', number];
  message: string;
  /** For a custom mapping listed twice, the index of its first listing. */
  duplicateOf?: number;
}

/**
 * Why a custom swap cannot join the ones listed before it, or undefined when
 * it can: the swap itself (validateMapping), a copy of a built-in swap, or
 * one already listed. The swaps panel, the stored settings and a config file
 * all ask this, so they keep and refuse the same swaps.
 */
export function customMappingProblem(
  m: { from: string; to: string },
  earlier: readonly { from: string; to: string }[],
): CustomProblem | undefined {
  return problemWith(m, firstListedIn(earlier));
}

/**
 * Where each key is first listed in a list of swaps, kept per list and
 * extended as the list grows: a caller that checks each entry against those
 * it kept so far (the stored settings on load) would otherwise look back over
 * the whole list for every entry, 11 s for 30,000 swaps. The lists are only
 * ever appended to or replaced; a list that shrank is read again.
 */
const listed = new WeakMap<readonly object[], { read: number; firstAt: Map<string, number> }>();
function firstListedIn(earlier: readonly { from: string; to: string }[]): (key: string) => number {
  let index = listed.get(earlier);
  if (!index || index.read > earlier.length) listed.set(earlier, (index = { read: 0, firstAt: new Map() }));
  for (; index.read < earlier.length; index.read++) {
    const key = mappingKey(earlier[index.read]!);
    if (!index.firstAt.has(key)) index.firstAt.set(key, index.read);
  }
  const { firstAt } = index;
  return (key) => firstAt.get(key) ?? -1;
}

type CustomProblem = { kind: 'invalid' | 'built-in' | 'duplicate'; message: string; duplicateOf?: number };

/** customMappingProblem, with the first earlier listing of a key (or -1) looked up however the caller keeps them. */
function problemWith(m: { from: string; to: string }, firstListed: (key: string) => number): CustomProblem | undefined {
  const problem = validateMapping(m.from, m.to);
  if (problem) return { kind: 'invalid', message: problem };
  const key = mappingKey(m);
  if (isBuiltInKey(key)) return { kind: 'built-in', message: plain('core.swaps.custom.builtIn', { key }) };
  const first = firstListed(key);
  if (first >= 0) return { kind: 'duplicate', message: plain('core.swaps.custom.twice', { key }), duplicateOf: first };
  return undefined;
}

/**
 * Everything wrong with mapping settings from an untrusted source, each
 * with where it is. Empty when every entry can be used. The web app drops
 * bad entries on load; a config file reports them instead.
 */
export function mappingSettingsProblems(settings: MappingSettings): MappingProblem[] {
  const out: MappingProblem[] = [];
  settings.disabled.forEach((key, i) => {
    if (!isBuiltInKey(key)) out.push({ path: ['disabled', i], message: plain('core.swaps.notBuiltIn', { key }) });
  });
  // Where each swap was first listed, filled in as the list is read: looking back over the list for every entry was
  // quadratic, 11 s for 30,000 custom swaps on a page load.
  const firstAt = new Map<string, number>();
  settings.custom.forEach((m, i) => {
    const problem = problemWith(m, (key) => firstAt.get(key) ?? -1);
    const key = mappingKey(m);
    if (!firstAt.has(key)) firstAt.set(key, i);
    if (!problem) return;
    const message = problem.kind === 'invalid' ? `${m.from}>${m.to}: ${problem.message}` : problem.message;
    out.push({ path: ['custom', i], message, ...(problem.duplicateOf !== undefined ? { duplicateOf: problem.duplicateOf } : {}) });
  });
  return out;
}

/** Every mapping the settings leave on, built-in first, set by set, then the user's own: the settings merged over the catalogue's sets. */
export function activeMappings(settings: MappingSettings): Mapping[] {
  const off = new Set(settings.disabled);
  return [
    ...builtInMappings().filter((m) => !off.has(mappingKey(m))),
    ...settings.custom.map((m) => ({ ...m, kind: 'custom' as const })),
  ];
}
