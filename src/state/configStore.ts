// The applied settings as one configuration: the format tep.yml and the
// package use (src/lib/config/), as JSON under one localStorage key. Options
// are written as values, never `preset`, so the passwords do not change when
// a typing mode's profile is re-measured; rules are written in full, and no
// site, since the app does not remember which preset filled them. The count
// is the app's own, beside the sort (tep keeps both in its output section).
//
// Settings saved before the configuration (four keys: the requirements, the
// sentence options, the typing mode, the swaps) are read once with their own
// repairs, written as the configuration, and removed.

import { checkConfig, type KeyPath } from '../lib/config/check';
import { fieldNamed, fieldsIn } from '../lib/config/fields';
import { configToJson, type Config } from '../lib/config/json';
import { emptyLayer, configLayer, layerSettings } from '../lib/config/resolve';
import { DEFAULT_APP_MODE } from '../lib/appModes';
import { DEFAULT_TYPING_MODE, type TypingMode } from '../lib/difficulty';
import { DEFAULT_SENTENCE_OPTIONS, type SentenceOptions } from '../lib/fromSentence';
import { DEFAULT_REQUIREMENTS, type Requirements } from '../lib/generate';
import { DEFAULT_MAPPING_SETTINGS, type MappingSettings } from '../lib/mappingSettings';
import { MAX_COUNT, MIN_COUNT } from '../lib/validation';
import { loadMappingSettings, STORAGE_KEY as MAPPINGS_KEY } from './mappingStore';
import { loadRequirementsReport, loadSentenceOptions, loadTypingMode, readRequirements, REQUIREMENTS_KEY, REQUIREMENTS_VERSION, SENTENCE_OPTIONS_KEY, TYPING_MODE_KEY } from './settingsStore';
import { isRecord, readJson, removeKey, writeJson, type KeyValueStore } from './storage';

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

/** The settings as a configuration: every rule, option and fitting option as a value, the typing mode, and the swaps. */
export function configOf(s: Omit<StoredSettings, 'req'> & { req: Omit<Requirements, 'count'> }): Config {
  const values = (group: 'rules' | 'options' | 'sentence') =>
    Object.fromEntries(
      fieldsIn(group).map((f) => [f.name, f.target.kind === 'req' ? s.req[f.target.key] : s.sentenceOptions[f.target.key]]),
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
 * A stored configuration as settings. A value that fails the check is left
 * out, and takes its default, rather than losing the rest; then any
 * contradiction is repaired as the requirements always were
 * (readRequirements). Fields of the requirements that went back to their
 * defaults are named in `reset`. The count is not here: the caller adds it.
 */
export function readConfig(raw: unknown): LoadedSettings {
  if (!isRecord(raw)) return DEFAULTS;
  let data = raw;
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

const has = (store: KeyValueStore | undefined, key: string) => {
  try {
    return !!store && store.getItem(key) !== null;
  } catch {
    return false;
  }
};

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
  const checked = checkConfig(raw);
  return checked.ok ? configToJson(checked.config) : undefined;
}
