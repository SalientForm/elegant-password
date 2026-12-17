// The applied settings as one configuration: the format tep.yml and the
// package use (src/lib/config/), as JSON under one localStorage key. Options
// are written as values, never `preset`, so the passwords do not change when
// a typing mode's profile is re-measured; rules are written in full, and no
// site, since the app does not remember which preset filled them. The count
// is the app's own, beside the sort (tep keeps both in its output section),
// each under its own key.
//
// Settings saved before the configuration (four keys: the requirements, the
// sentence options, the typing mode, the swaps) are read once with their own
// repairs, written as the configuration, and removed. readRequirements'
// repairs also run on every configuration loaded. What the swap settings
// mean is shared core (src/lib/mappingSettings.ts). None of these is a
// secret, so they live in localStorage. Anything malformed falls back to
// the default.

import { checkConfig, type KeyPath } from '../lib/config/check';
import { fieldNamed, fieldsIn } from '../lib/config/fields';
import { configToJson, type Config } from '../lib/config/json';
import { emptyLayer, configLayer, layerSettings } from '../lib/config/resolve';
import { DEFAULT_APP_MODE } from '../lib/appModes';
import { LENGTH_TAG_CHOICES, SHRINK_CHOICES } from '../lib/choices';
import { DEFAULT_TYPING_MODE, TYPING_MODE_IDS, type TypingMode } from '../lib/difficulty';
import type { LengthTag } from '../lib/fluff';
import { DEFAULT_SENTENCE_OPTIONS, SHRINK_FROM_RANGE, TARGET_LENGTH_RANGE, type SentenceOptions, type ShrinkStyle } from '../lib/fromSentence';
import { DEFAULT_REQUIREMENTS, type Requirements } from '../lib/generate';
import { COMFORT_SHARE } from '../lib/grammar';
import { customMappingProblem, DEFAULT_MAPPING_SETTINGS, type MappingSettings } from '../lib/mappingSettings';
import { DEFAULT_SORT, SORT_ORDERS, type SortOrder } from '../lib/sort';
import { BUILT_IN_MAPPINGS, mappingKey } from '../lib/twists';
import { allowedSymbolSet, FIELD_LABELS, MAX_COUNT, MIN_COUNT, ruleProblems } from '../lib/validation';
import { attempt, isBoolean, isFiniteNumber, isRecord, isString, readJson, removeKey, writeJson, type KeyValueStore } from './storage';

export const REQUIREMENTS_KEY = 'elegant-passwords:requirements:v1';
export const SENTENCE_OPTIONS_KEY = 'elegant-passwords:sentence-options:v1';
export const SORT_KEY = 'elegant-passwords:sort:v1';
export const TYPING_MODE_KEY = 'elegant-passwords:typing-mode:v1';

const SHRINK_STYLES: readonly ShrinkStyle[] = SHRINK_CHOICES.map((c) => c.value);
const LENGTH_TAGS: readonly LengthTag[] = LENGTH_TAG_CHOICES.map((c) => c.value);

/**
 * Saved with the requirements. Before version 2 there was no Automatic
 * separator to default to: ";" was the default, so nearly every saved ";"
 * is the default rather than a choice, and loads as Automatic, which is ";"
 * wherever ";" is allowed (the same passwords) and something allowed where
 * it is not. And 'auto' meant "a space where allowed, else ; . - , _", so
 * an older 'auto' with spaces allowed loads as a space, and its passwords
 * do not change either. "Ease awkward words" was off by default before
 * version 2 and is on now; an older saved "off" was that default, not a
 * choice, so it loads as the new default too.
 */
export const REQUIREMENTS_VERSION = 2;

export interface LoadedRequirements {
  req: Requirements;
  /** Saved fields that could not be used and are back to their defaults. */
  reset: (keyof Requirements)[];
}

/**
 * The stored requirements, and which saved fields had to go back to their
 * defaults: odd values field by field, then any contradiction (a minimum
 * above the maximum, symbols required and none allowed) repaired by
 * resetting as few fields as will do, never by discarding the rest.
 */
export function readRequirements(raw: unknown): LoadedRequirements {
  if (!isRecord(raw)) return { req: DEFAULT_REQUIREMENTS, reset: [] };
  const out: Record<string, unknown> = { ...DEFAULT_REQUIREMENTS };
  const reset = new Set<keyof Requirements>();
  for (const key of KEYS) {
    if (!own(raw, key)) continue; // saved before the field existed: the default, and nothing to report
    const value = raw[key];
    // The default's own type; a comfort the core knows; never NaN or an infinity.
    const ok = typeof value === typeof DEFAULT_REQUIREMENTS[key] && (key !== 'comfort' || own(COMFORT_SHARE, value as string)) && (typeof value !== 'number' || Number.isFinite(value));
    if (ok) out[key] = value;
    else reset.add(key);
  }
  if (raw.version !== REQUIREMENTS_VERSION) {
    if (out.separator === ';') out.separator = 'auto';
    else if (out.separator === 'auto' && out.allowSpaces === true) out.separator = ' ';
    if (out.easeSwaps === false) out.easeSwaps = DEFAULT_REQUIREMENTS.easeSwaps;
  }
  const req = out as unknown as Requirements;
  const fixed = repair(req);
  for (const key of KEYS) if (fixed[key] !== req[key]) reset.add(key);
  return { req: fixed, reset: KEYS.filter((k) => reset.has(k)) };
}

const KEYS = Object.keys(DEFAULT_REQUIREMENTS) as (keyof Requirements)[];
// Style before rules: a separator the rules forbid goes back to Automatic rather than the rules being loosened.
const REPAIR_ORDER: (keyof Requirements)[] = ['separator', ...KEYS.filter((k) => k !== 'separator')];
const valid = (req: Requirements) => ruleProblems(req).length === 0;

/** The rules with as few fields reset as makes them hold: one, then two, then each in turn on top of the last. */
function repair(req: Requirements): Requirements {
  if (valid(req)) return req;
  const tries = [
    ...REPAIR_ORDER.map((key) => [key]),
    ...REPAIR_ORDER.flatMap((a) => REPAIR_ORDER.filter((b) => b !== a).map((b) => [a, b])),
    ...REPAIR_ORDER.map((_, i) => REPAIR_ORDER.slice(0, i + 1)),
  ];
  for (const which of tries) {
    const fixed = Object.assign({ ...req }, ...which.map((k) => ({ [k]: DEFAULT_REQUIREMENTS[k] }))) as Requirements;
    if (valid(fixed)) return fixed;
  }
  return DEFAULT_REQUIREMENTS;
}

/** One line for the options column when saved settings had to be repaired on load, else null. */
export function resetNotice(reset: readonly (keyof Requirements)[]): string | null {
  if (!reset.length) return null;
  return `Some saved settings could not be used, so they are back to their defaults: ${reset.map((k) => FIELD_LABELS[k]).join(', ')}.`;
}

const own = (o: object, key: string) => Object.prototype.hasOwnProperty.call(o, key); // never a prototype key such as "toString"

/** A whole number inside the core's range for its field (fromSentence.ts), the one each front end's field takes. */
const inRange = (x: unknown, range: { min: number; max: number }): x is number => isFiniteNumber(x) && Number.isInteger(x) && x >= range.min && x <= range.max;

/** The stored sentence options, field by field: a value outside its field's range falls back to the default, like anything else odd. */
export function parseSentenceOptions(raw: unknown): SentenceOptions {
  if (!isRecord(raw)) return DEFAULT_SENTENCE_OPTIONS;
  const d = DEFAULT_SENTENCE_OPTIONS;
  const shrinkFrom = inRange(raw.shrinkFrom, SHRINK_FROM_RANGE) ? raw.shrinkFrom : d.shrinkFrom;
  const targetLength = raw.targetLength === null ? null : inRange(raw.targetLength, TARGET_LENGTH_RANGE) ? raw.targetLength : d.targetLength;
  return {
    shrink: isString(raw.shrink) && SHRINK_STYLES.includes(raw.shrink as ShrinkStyle) ? (raw.shrink as ShrinkStyle) : d.shrink,
    shrinkFrom,
    allowDropping: isBoolean(raw.allowDropping) ? raw.allowDropping : d.allowDropping,
    smallWordInitials: isBoolean(raw.smallWordInitials) ? raw.smallWordInitials : d.smallWordInitials,
    targetLength,
    padding: isBoolean(raw.padding) ? raw.padding : d.padding,
    lengthTag: isString(raw.lengthTag) && LENGTH_TAGS.includes(raw.lengthTag as LengthTag) ? (raw.lengthTag as LengthTag) : d.lengthTag,
  };
}

export const loadRequirementsReport = (store: KeyValueStore | undefined) => readRequirements(readJson(store, REQUIREMENTS_KEY));
export const loadSentenceOptions = (store: KeyValueStore | undefined) => parseSentenceOptions(readJson(store, SENTENCE_OPTIONS_KEY));
// Earlier versions stored 'easiest' and 'strongest'.
const EARLIER_SORTS: Record<string, SortOrder> = { easiest: 'difficulty', strongest: 'strength' };
export function parseSort(raw: unknown): SortOrder {
  const sort = isString(raw) && own(EARLIER_SORTS, raw) ? EARLIER_SORTS[raw] : raw;
  return SORT_ORDERS.includes(sort as SortOrder) ? (sort as SortOrder) : DEFAULT_SORT;
}

export const loadSort = (store: KeyValueStore | undefined) => parseSort(readJson(store, SORT_KEY));
export const saveSort = (store: KeyValueStore | undefined, sort: SortOrder) => writeJson(store, SORT_KEY, sort);

export const parseTypingMode = (raw: unknown): TypingMode => (TYPING_MODE_IDS.includes(raw as TypingMode) ? (raw as TypingMode) : DEFAULT_TYPING_MODE);
export const loadTypingMode = (store: KeyValueStore | undefined) => parseTypingMode(readJson(store, TYPING_MODE_KEY));

export const MAPPINGS_KEY = 'elegant-passwords:mappings:v1';

/** Stored settings as parsed JSON, dropping anything malformed rather than failing. */
export function parseMappingSettings(raw: unknown): MappingSettings {
  if (!isRecord(raw)) return DEFAULT_MAPPING_SETTINGS;
  const builtIn = new Set(BUILT_IN_MAPPINGS.map(mappingKey));
  const disabled = Array.isArray(raw.disabled) ? raw.disabled.filter((k): k is string => isString(k) && builtIn.has(k)) : [];
  // A custom swap is kept only if the swaps panel would have added it: the core's one rule (customMappingProblem).
  const custom: { from: string; to: string }[] = [];
  if (Array.isArray(raw.custom)) {
    for (const m of raw.custom) {
      if (isRecord(m) && isString(m.from) && isString(m.to) && !customMappingProblem(m as { from: string; to: string }, custom)) custom.push({ from: m.from, to: m.to });
    }
  }
  return { disabled, custom };
}

export const loadMappingSettings = (store: KeyValueStore | undefined): MappingSettings => parseMappingSettings(readJson(store, MAPPINGS_KEY));

export const CONFIG_KEY = 'elegant-passwords:config:v1';
export const COUNT_KEY = 'elegant-passwords:count:v1';

/** The keys the configuration replaced, read once and removed. */
export const EARLIER_KEYS = [REQUIREMENTS_KEY, SENTENCE_OPTIONS_KEY, TYPING_MODE_KEY, MAPPINGS_KEY] as const;

/** What the configuration and the count hold: the applied settings, less the sentence in the box. */
export interface StoredSettings {
  /** The requirements, `count` among them (saved under its own key). */
  req: Requirements;
  sentenceOptions: SentenceOptions;
  mappingSettings: MappingSettings;
  typingMode: TypingMode;
}

export interface LoadedSettings extends StoredSettings {
  /** Saved fields that could not be used and are back to their defaults. */
  reset: (keyof Requirements)[];
}

const DEFAULTS: LoadedSettings = {
  req: DEFAULT_REQUIREMENTS,
  sentenceOptions: DEFAULT_SENTENCE_OPTIONS,
  mappingSettings: DEFAULT_MAPPING_SETTINGS,
  typingMode: DEFAULT_TYPING_MODE,
  reset: [],
};

/**
 * The symbols field as a configuration holds it: the keyboard symbols in it,
 * each once. Whatever else the field held (a space, a letter, a symbol typed
 * again: the form names them "Not used") the tool never used, and the check
 * of a configuration refuses.
 */
export const usedSymbols = (allowedSymbols: string) => allowedSymbolSet({ allowedSymbols }).join('');

/** The settings as a configuration: every rule, option and fitting option as a value, the typing mode, and the swaps. */
export function configOf(s: Omit<StoredSettings, 'req'> & { req: Omit<Requirements, 'count'> }): Config {
  const req = { ...s.req, allowedSymbols: usedSymbols(s.req.allowedSymbols) };
  const values = (group: 'rules' | 'options' | 'sentence') =>
    Object.fromEntries(
      fieldsIn(group).map((f) => [f.name, f.target.kind === 'req' ? req[f.target.key] : s.sentenceOptions[f.target.key]]),
    );
  return configToJson({
    appMode: DEFAULT_APP_MODE,
    typingMode: s.typingMode,
    rules: values('rules'),
    options: values('options'),
    sentence: values('sentence'),
    swaps: s.mappingSettings,
  });
}

/** Where a problem is cut back to what can be left out: a key in a section, an entry in a swaps list, or a top-level key. */
const droppable = (path: KeyPath) => path.slice(0, path[0] === 'swaps' ? 3 : 2);
const DROP = Symbol('drop');

/** The data with each path left out; an entry in a list is taken out of it. */
function without(data: Record<string, unknown>, paths: readonly KeyPath[]): Record<string, unknown> {
  const copy = structuredClone(data);
  for (const path of paths) {
    let at: unknown = copy;
    for (const key of path.slice(0, -1)) at = isRecord(at) || Array.isArray(at) ? (at as Record<string | number, unknown>)[key] : undefined;
    if (isRecord(at) || Array.isArray(at)) (at as Record<string | number, unknown>)[path.at(-1)!] = DROP;
  }
  const clean = (x: unknown): unknown =>
    Array.isArray(x) ? x.filter((v) => v !== DROP).map(clean) : isRecord(x) ? Object.fromEntries(Object.entries(x).filter(([, v]) => v !== DROP).map(([k, v]) => [k, clean(v)])) : x;
  return clean(copy) as Record<string, unknown>;
}

/**
 * A stored configuration with its symbols as configOf writes them. An
 * earlier release wrote the field as typed, which fails the check; read as
 * the symbols in it, the record keeps the symbols it was used with instead
 * of going back to the default list.
 */
function withUsedSymbols<T>(raw: T): T {
  if (!isRecord(raw) || !isRecord(raw.rules) || !isString(raw.rules.symbols)) return raw;
  return { ...raw, rules: { ...raw.rules, symbols: usedSymbols(raw.rules.symbols) } };
}

/**
 * A stored configuration as settings. A value that fails the check is left
 * out, and takes its default, rather than losing the rest; then any
 * contradiction is repaired as the requirements always were
 * (readRequirements). Fields of the requirements that went back to their
 * defaults are named in `reset`. The count is not here: the caller adds it.
 */
export function readConfig(raw: unknown): LoadedSettings {
  if (!isRecord(raw)) return DEFAULTS;
  let data = withUsedSymbols(raw);
  const dropped: KeyPath[] = [];
  let checked = checkConfig(data);
  for (let tries = 0; !checked.ok && tries < 4; tries++) {
    // A problem with the whole or its version: not a configuration this release wrote.
    if (checked.problems.some((p) => p.path.length === 0 || p.path[0] === 'version')) return DEFAULTS;
    const paths = checked.problems.map((p) => droppable(p.path));
    dropped.push(...paths);
    data = without(data, paths);
    checked = checkConfig(data);
  }
  if (!checked.ok) return DEFAULTS;

  const layered = layerSettings(configLayer(checked.config, () => null), emptyLayer());
  if (!layered.ok) return DEFAULTS; // never: a configuration holds no rules text
  const repaired = readRequirements({ ...layered.req, version: REQUIREMENTS_VERSION });
  const reset = new Set(repaired.reset);
  for (const path of dropped) {
    const f = path.length === 2 && (path[0] === 'rules' || path[0] === 'options') ? fieldNamed(String(path[1])) : undefined;
    if (f?.target.kind === 'req') reset.add(f.target.key);
  }
  return {
    req: repaired.req,
    sentenceOptions: layered.sentenceOptions,
    mappingSettings: layered.mappingSettings,
    typingMode: layered.typingMode,
    reset: (Object.keys(DEFAULT_REQUIREMENTS) as (keyof Requirements)[]).filter((k) => reset.has(k)),
  };
}

/** A stored count, or the default. */
export function readCount(raw: unknown): number {
  return typeof raw === 'number' && Number.isInteger(raw) && raw >= MIN_COUNT && raw <= MAX_COUNT ? raw : DEFAULT_REQUIREMENTS.count;
}

const has = (store: KeyValueStore | undefined, key: string) => attempt(() => !!store && store.getItem(key) !== null, false);

/** Write the settings as the configuration and the count; false when either could not be written. */
export function saveSettings(store: KeyValueStore | undefined, s: StoredSettings): boolean {
  const config = writeJson(store, CONFIG_KEY, configOf(s));
  const count = writeJson(store, COUNT_KEY, s.req.count);
  return config && count;
}

/**
 * The saved settings. With no configuration saved but settings under the
 * earlier keys, those are read (with their repairs), written as the
 * configuration and removed, once the configuration is written.
 */
export function loadSettings(store: KeyValueStore | undefined): LoadedSettings {
  if (!has(store, CONFIG_KEY) && EARLIER_KEYS.some((k) => has(store, k))) {
    const { req, reset } = loadRequirementsReport(store);
    const earlier: LoadedSettings = { req, sentenceOptions: loadSentenceOptions(store), mappingSettings: loadMappingSettings(store), typingMode: loadTypingMode(store), reset };
    if (saveSettings(store, earlier)) for (const k of EARLIER_KEYS) removeKey(store, k);
    return earlier;
  }
  const loaded = readConfig(readJson(store, CONFIG_KEY));
  return { ...loaded, req: { ...loaded.req, count: readCount(readJson(store, COUNT_KEY)) } };
}

/** A configuration saved with a My list entry, as the current version, or undefined when it fails the check. */
export function entryConfig(raw: unknown): Config | undefined {
  if (raw === undefined) return undefined;
  const checked = checkConfig(withUsedSymbols(raw));
  return checked.ok ? configToJson(checked.config) : undefined;
}
