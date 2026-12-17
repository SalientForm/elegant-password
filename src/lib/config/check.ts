// Checking a configuration given as plain data, its JSON form: which keys
// may be where (a zod schema), each value in the engine's terms (the field
// table), and every problem at once, each at the key path it is about. The
// YAML reader (yaml.ts) turns those paths into lines. A front end with
// sections of its own (tep's output) passes their fields, and they are
// checked as the core's own are.

import { z } from 'zod';
import { commas, plain } from '../messages';
import { type MappingSettings, mappingSettingsProblems } from '../swaps';
import { withoutFullStop } from '../text';
import { appModeNames, fieldsIn, lookup, meant, modeNames, parseValue, shownValue, siteNames, type FieldGroup, type FieldOf, type Named, type NamedKind } from './fields';
import { CONFIG_VERSION, emptyModel, READ_VERSIONS, versionsRead, type ConfigModel } from './json';

/** Where a problem is: ["rules", "max-length"], ["swaps", "custom", 1, "to"]; [] for the configuration as a whole. */
export type KeyPath = readonly (string | number)[];

/**
 * A problem a front end may word its own way, with what its wording needs.
 * Each still has a message, worded for no front end in particular.
 */
export type CheckCode = { code: 'empty' } | { code: 'newer-version'; version: number };

export type CheckProblem = {
  path: KeyPath;
  /** The key itself is the problem (one that is not known there), not its value. */
  key?: boolean;
  /** The setting whose value is wrong, when the problem is a value. */
  field?: FieldOf;
  message: string;
} & (CheckCode | { code?: undefined });

/** A front end's own sections (tep's output), by name, each with its fields. They come after the core's sections. */
export type ExtraSections<G extends string> = { readonly [K in G]: readonly FieldOf[] };

/** The model, with a front end's own sections when it passed any. */
export type CheckedModel<G extends string> = ConfigModel & Record<G, Record<string, unknown>>;

export type Checked<G extends string = never> = { ok: true; config: CheckedModel<G> } | { ok: false; problems: CheckProblem[] };

/** The core's sections of settings. */
const CORE_SECTIONS: readonly FieldGroup[] = ['rules', 'options', 'sentence'];
const SWAP_KEYS = ['off', 'custom'];

/**
 * Check a configuration's plain data (the JSON form of a tep.yml) and give
 * its model in the engine's terms, or every problem with its key path.
 * Nothing is fixed to fit.
 */
export function checkConfig<G extends string = never>(input: unknown, extra?: ExtraSections<G>): Checked<G> {
  const extras = (extra ?? {}) as Record<string, readonly FieldOf[]>;
  const fieldsOf = (section: string): readonly FieldOf[] => extras[section] ?? ((CORE_SECTIONS as readonly string[]).includes(section) ? fieldsIn(section as FieldGroup) : []);
  const problems: CheckProblem[] = [];
  const add = (path: KeyPath, message: string, more: { key?: true; field?: FieldOf } | CheckCode = {}) => problems.push({ path, message, ...more });
  const failed = (): Checked<G> => ({ ok: false, problems });

  if (input === undefined || input === null || input === '') {
    add([], plain('config.check.empty', { version: CONFIG_VERSION }), { code: 'empty' });
    return failed();
  }
  if (typeof input !== 'object' || Array.isArray(input)) {
    add([], plain('config.check.notMap', { version: CONFIG_VERSION, found: described(input) }));
    return failed();
  }
  const data = input as Record<string, unknown>;
  const version = data.version;

  // The keys are those of the version the configuration states; with none, or one this release does not read, this
  // release's. A key of the other version is named as such, not as an unknown key.
  const v1 = version === 1;
  const modeKeys = v1 ? ['mode'] : ['app-mode', 'typing-mode'];
  const otherVersion: Record<string, string> = v1
    ? { 'app-mode': plain('config.check.version2Key.app-mode'), 'typing-mode': plain('config.check.version2Key.typing-mode') }
    : { mode: plain('config.check.version1Key.mode', { version: CONFIG_VERSION }) };
  const shaped = { ...data };
  // Said after the version, which decides them, or before the shape's problems when those stop the check.
  const renamed: CheckProblem[] = [];
  for (const [key, message] of Object.entries(otherVersion)) {
    if (!(key in data)) continue;
    renamed.push({ path: [key], key: true, message });
    delete shaped[key];
  }

  // The shape, with zod: which keys may be where, and which must be maps.
  const any = z.unknown().optional();
  const keys = (names: readonly string[]) => Object.fromEntries(names.map((name) => [name, any]));
  const section = (fields: readonly FieldOf[]) => z.strictObject(keys(fields.map((f) => f.name))).nullish();
  const list = z.array(z.unknown()).nullish();
  const shape = z.strictObject({
    version: any,
    ...keys(modeKeys),
    site: any,
    rules: section(fieldsIn('rules')),
    options: any,
    sentence: section(fieldsIn('sentence')),
    swaps: z.strictObject({ off: list, custom: list }).nullish(),
    ...Object.fromEntries(Object.entries(extras).map(([name, fields]) => [name, section(fields)])),
  });
  const topKeys = Object.keys(shape.shape);
  const checked = shape.safeParse(shaped);
  if (!checked.success) {
    problems.push(...renamed);
    for (const issue of checked.error.issues) {
      const path = issue.path as (string | number)[];
      if (issue.code === 'unrecognized_keys') {
        const where = path.length ? path.join('.') : plain('config.check.topLevel');
        const allowed = path.length === 0 ? topKeys : path[0] === 'swaps' ? SWAP_KEYS : fieldsOf(String(path[0])).map((f) => f.name);
        for (const key of issue.keys) add([...path, key], unknownKey(key, where, allowed), { key: true });
      } else if (issue.code === 'invalid_type') {
        const expected = issue.expected === 'object' ? plain('config.check.aMap') : issue.expected === 'array' ? plain('config.check.aList') : issue.expected;
        add(path, plain('config.check.wrongType', { path: path.join('.'), expected, found: described(valueAt(data, path)) }));
      } else {
        // zod's own words, for a shape problem the schema above never makes: a developer's to fix.
        add(path, plain('config.check.other', { path: path.join('.') || plain('config.check.theFile'), problem: issue.message }));
      }
    }
    return failed();
  }

  const model = { ...emptyModel(), ...Object.fromEntries(Object.keys(extras).map((name) => [name, {}])) } as CheckedModel<G>;

  // version: required, and one this release reads.
  if (version === undefined) add(['version'], plain('config.check.noVersion', { version: CONFIG_VERSION }));
  else if (typeof version === 'number' && Number.isInteger(version) && version > CONFIG_VERSION) {
    add(['version'], plain('config.check.newerVersion', { version, read: versionsRead() }), { code: 'newer-version', version });
  } else if (!READ_VERSIONS.includes(version as number)) add(['version'], plain('config.check.badVersion', { versions: READ_VERSIONS.map(String), found: described(version) }));
  problems.push(...renamed);

  /** A named value (a mode, a site preset) at a top-level key: its entry, or a problem there. */
  const named = <T>(key: string, what: NamedKind, names: readonly Named<T>[]) => {
    const value = data[key];
    if (value === undefined || value === null) return undefined;
    const r = typeof value === 'string' ? lookup(what, names, value) : { ok: false as const, error: plain(`config.lookup.${what}.notText`, { names: commas(names.map((n) => n.name)) }) };
    if (r.ok) return r;
    add([key], plain('config.check.atKey', { key, error: r.error }));
    return undefined;
  };
  // Version 1's mode is version 2's typing-mode, and its app mode is the only one there was: left unstated.
  const typingMode = named(v1 ? 'mode' : 'typing-mode', 'typingMode', modeNames());
  if (typingMode) model.typingMode = typingMode.value;
  const appMode = v1 ? undefined : named('app-mode', 'appMode', appModeNames());
  if (appMode) model.appMode = appMode.value;
  const site = named('site', 'sitePreset', siteNames());
  if (site) model.site = site.name;

  const readSection = (name: string, into: Record<string, unknown>) => {
    const values = data[name] as Record<string, unknown> | null | undefined;
    if (!values) return;
    for (const f of fieldsOf(name)) {
      if (!(f.name in values)) continue;
      const r = parseValue(f, values[f.name]);
      if (r.ok) into[f.name] = r.value;
      // A value close to a choice ends in the question of which was meant: that mark ends the problem, with no full stop.
      else add([name, f.name], plain(r.asked ? 'config.check.valueAsked' : 'config.check.value', { path: `${name}.${f.name}`, error: r.error }), { field: f });
    }
  };
  readSection('rules', model.rules);
  readSection('sentence', model.sentence);
  for (const name of Object.keys(extras)) readSection(name, (model as Record<string, Record<string, unknown>>)[name]!);

  // options: "preset", or a map of option values.
  const options = data.options;
  if (options === undefined || options === null || options === 'preset') {
    model.options = 'preset';
  } else if (typeof options === 'object' && !Array.isArray(options)) {
    const allowed = fieldsIn('options').map((f) => f.name);
    for (const key of Object.keys(options)) {
      if (!allowed.includes(key)) add(['options', key], unknownKey(key, 'options', allowed), { key: true });
    }
    model.options = {};
    readSection('options', model.options);
  } else {
    add(['options'], plain('config.check.options', { found: described(options) }));
  }

  // swaps: built-in swaps switched off, and the user's own.
  const swaps = data.swaps as { off?: unknown[] | null; custom?: unknown[] | null } | null | undefined;
  if (swaps) {
    const settings: MappingSettings = { disabled: [], custom: [] };
    // Where each kept entry is in the list, since malformed ones are left out of the settings.
    const at = { disabled: [] as number[], custom: [] as number[] };
    (swaps.off ?? []).forEach((key, i) => {
      if (typeof key === 'string') {
        settings.disabled.push(key);
        at.disabled.push(i);
      } else add(['swaps', 'off', i], plain('config.check.swapOff', { n: i + 1, found: described(key) }));
    });
    (swaps.custom ?? []).forEach((entry, i) => {
      const e = entry as Record<string, unknown> | null;
      const keys = e && typeof e === 'object' ? Object.keys(e) : [];
      if (!e || typeof e !== 'object' || Array.isArray(e) || keys.some((k) => k !== 'from' && k !== 'to')) {
        add(['swaps', 'custom', i], plain('config.check.swapCustom', { n: i + 1, found: described(entry) }));
      } else if (typeof e.from !== 'string' || typeof e.to !== 'string') {
        // A swap to a digit written bare reads as a number: say so, with the quoting that fixes it.
        const [k, v] = typeof e.from !== 'string' ? ['from', e.from] : ['to', e.to];
        add(['swaps', 'custom', i, k], plain('config.check.swapNotText', { n: i + 1, key: k, found: v === undefined ? plain('config.check.nothing') : JSON.stringify(v), value: String(v ?? '') }));
      } else {
        settings.custom.push({ from: e.from, to: e.to });
        at.custom.push(i);
      }
    });
    for (const p of mappingSettingsProblems(settings)) {
      const [list, kept] = p.path;
      const i = at[list][kept]!;
      const name = list === 'disabled' ? 'off' : 'custom';
      const problem = withoutFullStop(p.message);
      add(['swaps', name, i], p.duplicateOf === undefined ? plain('config.check.swap', { list: name, n: i + 1, problem }) : plain('config.check.swapAlso', { list: name, n: i + 1, problem, also: at.custom[p.duplicateOf]! + 1 }));
    }
    model.swaps = settings;
  }

  return problems.length ? failed() : { ok: true, config: model };
}

/** The value at a key path in plain data, or undefined when there is none. */
export function valueAt(data: unknown, path: KeyPath): unknown {
  let value = data;
  for (const step of path) {
    if (value === null || typeof value !== 'object') return undefined;
    value = (value as Record<string | number, unknown>)[step];
  }
  return value;
}

const unknownKey = (key: string, where: string, allowed: readonly string[]) => plain('config.check.unknownKey', { key, where, meant: meant(key, allowed), keys: commas(allowed) });

/** What was found, as a message says it: "a list", "the text "one"", "12", "nothing". */
function described(value: unknown): string {
  if (value === undefined || value === null) return plain('config.check.nothing');
  if (Array.isArray(value)) return plain('config.check.aList');
  if (typeof value === 'object') return plain('config.check.aMapFound');
  return typeof value === 'string' ? plain('config.check.text', { shown: shownValue(value) }) : shownValue(value);
}
