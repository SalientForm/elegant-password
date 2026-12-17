// A configuration's vocabulary, once. Every setting it can hold: its key, its
// label, what values it accepts, and how a value reads back. The config
// schema, the package's API, tep's flags, help, messages and wizard, and the
// Fun page's CLI prompt all read this table, so none of them can disagree
// with another. tep adds its own output settings (src/cli/fields.ts). And the
// names it takes for app modes, typing modes, site presets, strength presets
// and choices: each one's stable id (and its aliases), never made from its
// label, so a translated label renames nothing and a preset added to the app
// is a name tep knows; with "did you mean" for a name that is not one.

import { derived, limits } from '../catalog';
import { appModes, comfortChoices, lengthTagChoices, separatorKinds, shrinkChoices, sortChoices, type AppMode, type NamedChoice } from '../choices';
import { typingModes, type TypingMode } from '../difficulty';
import type { SentenceOptions } from '../fromSentence';
import { separatorExample, strengthPresets, type Requirements } from '../generate';
import { lookupKey } from '../keyboard';
import { profileLabels } from '../modeProfiles';
import { sitePresets, type SitePreset } from '../sitePresets';
import { commas, plain } from '../messages';
import { asClause, lowerFirst } from '../text';
import { fieldLabels, isSymbol, maxDigits } from '../validation';

// ---------------------------------------------------------------- names

/** Edit distance counting a swap of two neighbouring letters as one edit ("spcae" is one from "space"), for "did you mean". */
export function distance(a: string, b: string): number {
  const d: number[][] = Array.from({ length: a.length + 1 }, (_, i) => Array.from({ length: b.length + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)));
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let best = Math.min(d[i - 1]![j]! + 1, d[i]![j - 1]! + 1, d[i - 1]![j - 1]! + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) best = Math.min(best, d[i - 2]![j - 2]! + 1);
      d[i]![j] = best;
    }
  }
  return d[a.length]![b.length]!;
}

/** The candidate `input` is most likely a slip for: within a third of its length in edits, or one it starts. Undefined when none is close. */
export function closest(input: string, candidates: readonly string[]): string | undefined {
  const typed = input.toLowerCase();
  if (!typed) return undefined;
  // Text over twice as long as every candidate is a slip for none of them (the edits alone pass a third of its
  // length), and counting them fills a table as large as the text: a megabyte in place of a name took seconds.
  if (typed.length > 2 * Math.max(...candidates.map((c) => c.length))) return undefined;
  const prefixed = candidates.filter((c) => c.startsWith(typed));
  if (prefixed.length === 1) return prefixed[0];
  let best: string | undefined;
  let bestD = Infinity;
  for (const c of candidates) {
    const d = distance(typed, c);
    if (d < bestD) {
      best = c;
      bestD = d;
    }
  }
  return best !== undefined && bestD <= Math.max(1, Math.floor(Math.max(typed.length, best.length) / 3)) ? best : undefined;
}

/**
 * " Did you mean x?" for the candidate `input` is most likely a slip for, to
 * follow a sentence, or ". Did you mean x?" to end a clause and follow it;
 * nothing when none is close.
 */
export const meant = (input: string, candidates: readonly string[], after: 'sentence' | 'clause' = 'sentence') => {
  const near = closest(input, candidates);
  return near ? plain(after === 'sentence' ? 'config.meant.afterSentence' : 'config.meant.afterClause', { name: near }) : '';
};

export interface Named<T> {
  name: string;
  /** Other names that mean the same. */
  aliases: string[];
  label: string;
  value: T;
}

/** The app modes by id. */
export const appModeNames = (): readonly Named<AppMode>[] => derived('config.appModeNames', () => appModes().map((m) => ({ name: m.id, aliases: [...m.aliases], label: m.label, value: m.id })));

/** The typing modes by id, with their aliases ("minimal-quick" for quick). */
export const modeNames = (): readonly Named<TypingMode>[] => derived('config.modeNames', () => typingModes().map((m) => ({ name: m.id, aliases: [...m.aliases], label: m.label, value: m.id })));

/** The site presets by id. */
export const siteNames = (): readonly Named<SitePreset>[] => derived('config.siteNames', () => sitePresets().map((p) => ({ name: p.id, aliases: [...p.aliases], label: p.label, value: p })));

export type Lookup<T> = { ok: true; value: T; name: string } | { ok: false; error: string };

/** What a lookup names: its messages are config.lookup.<what>.*. */
export type NamedKind = 'typingMode' | 'appMode' | 'sitePreset';

/** The names there are, as a message lists them: "quick (or minimal-quick), ten-finger". */
export const namesListed = (names: readonly Named<unknown>[]) => commas(names.map((n) => (n.aliases.length ? plain('config.lookup.withAliases', { name: n.name, aliases: commas(n.aliases) }) : n.name)));

/** The entry `input` names, or a message listing the names there are and the likeliest one meant. */
export function lookup<T>(what: NamedKind, names: readonly Named<T>[], input: string): Lookup<T> {
  const typed = input.trim().toLowerCase();
  const hit = names.find((n) => n.name === typed || n.aliases.includes(typed));
  if (hit) return { ok: true, value: hit.value, name: hit.name };
  return { ok: false, error: plain(`config.lookup.${what}.unknown`, { input, names: namesListed(names), meant: meant(typed, names.flatMap((n) => [n.name, ...n.aliases])) }) };
}

/** An app mode's name as a configuration writes it. */
export const appModeName = (mode: AppMode) => appModeNames().find((m) => m.value === mode)!.name;
/** A typing mode's name as a configuration writes it. */
export const modeName = (mode: TypingMode) => modeNames().find((m) => m.value === mode)!.name;
/** A site preset's name as tep writes it. */
export const siteName = (preset: SitePreset) => siteNames().find((s) => s.value === preset)!.name;

// ---------------------------------------------------------------- settings

/** Where a setting lives in a configuration. */
export type FieldGroup = 'rules' | 'options' | 'sentence';

/** What a setting holds in the engine's terms. */
export type FieldTarget = { kind: 'req'; key: Exclude<keyof Requirements, 'count'> } | { kind: 'sentence'; key: keyof SentenceOptions };

export type FieldKind =
  | { type: 'int'; min: number; max: number }
  | { type: 'bool' }
  | { type: 'choice'; choices: readonly NamedChoice<string>[] }
  /** Allowed symbols: printable keyboard symbols, each once; '' for none. */
  | { type: 'symbols' }
  /** auto, space, none, or one keyboard symbol. */
  | { type: 'separator' }
  /** A strength preset's name or a number of bits. */
  | { type: 'strength' }
  /** A number of characters, or none. */
  | { type: 'target-length' };

/** A setting. A front end with settings of its own (tep's output) widens the group and the target. */
export interface ConfigField<G extends string = FieldGroup, T = FieldTarget> {
  /** The config key without its group, and tep's flag without its dashes: "max-length". */
  name: string;
  group: G;
  target: T;
  /** How messages name it: "maximum length". */
  label: string;
  /** One line for help. */
  description: string;
  kind: FieldKind;
}

/** What parsing, formatting and describing a value need of its field. */
export type FieldOf = Pick<ConfigField, 'name' | 'kind'>;

export const int = (min: number, max: number): FieldKind => ({ type: 'int', min, max });
const bool: FieldKind = { type: 'bool' };
const req = (key: Exclude<keyof Requirements, 'count'>): FieldTarget => ({ kind: 'req', key });
const sentence = (key: keyof SentenceOptions): FieldTarget => ({ kind: 'sentence', key });

/** The separators that are not one symbol, by the names tep takes: their ids (auto, space, none). */
export const separatorNames = (): readonly { name: string; value: string }[] => derived('config.separatorNames', () => separatorKinds().map((c) => ({ name: c.id, value: c.value })));

/** A choice by its id or one of its aliases (the shrink style that keeps words whole is also "keep", the web form's word for it). */
const choiceNamed = (choices: readonly NamedChoice<string>[], name: string) => choices.find((c) => c.id === name) ?? choices.find((c) => c.aliases.includes(name));

/** Every setting a configuration can hold, in its order, built from the catalogue's labels and limits. */
export const configFields = (): readonly ConfigField[] =>
  derived('config.fields', (): readonly ConfigField[] => {
    const labels = fieldLabels();
    const headings = profileLabels();
    const L = limits();
    const separators = separatorNames().map((s) => s.name);
    const required = (label: string) => plain('config.field.required', { label });
    const said = (name: string, params?: Record<string, string | number>) => plain(`config.field.${name}.description`, params);
    const labelled = (name: string) => plain(`config.field.${name}.label`);
    return [
      // The site's rules.
      { name: 'min-length', group: 'rules', target: req('minLength'), label: labels.minLength, description: said('min-length'), kind: int(L.minLength, L.maxLength) },
      { name: 'max-length', group: 'rules', target: req('maxLength'), label: labels.maxLength, description: said('max-length'), kind: int(L.minLength, L.maxLength) },
      { name: 'min-uppercase', group: 'rules', target: req('minUppercase'), label: required(labels.minUppercase), description: said('min-uppercase'), kind: int(0, L.maxUppercase) },
      { name: 'min-lowercase', group: 'rules', target: req('minLowercase'), label: required(labels.minLowercase), description: said('min-lowercase'), kind: int(0, L.maxLowercase) },
      { name: 'min-digits', group: 'rules', target: req('minDigits'), label: required(labels.minDigits), description: said('min-digits'), kind: int(0, maxDigits()) },
      { name: 'min-symbols', group: 'rules', target: req('minSymbols'), label: required(labels.minSymbols), description: said('min-symbols'), kind: int(0, L.maxSymbols) },
      { name: 'symbols', group: 'rules', target: req('allowedSymbols'), label: labels.allowedSymbols, description: said('symbols'), kind: { type: 'symbols' } },
      { name: 'spaces', group: 'rules', target: req('allowSpaces'), label: labels.allowSpaces, description: said('spaces'), kind: bool },
      // How the user likes passwords made: what a typing mode fills in.
      { name: 'strength', group: 'options', target: req('targetBits'), label: lowerFirst(headings.targetBits), description: said('strength', { presets: commas(strengthPresets().map((p) => p.id)), max: L.maxTargetBits }), kind: { type: 'strength' } },
      { name: 'shortest', group: 'options', target: req('shortest'), label: lowerFirst(headings.shortest), description: headings.shortest, kind: bool },
      { name: 'comfort', group: 'options', target: req('comfort'), label: lowerFirst(headings.comfort), description: said('comfort'), kind: { type: 'choice', choices: comfortChoices() } },
      { name: 'avoid-pinky', group: 'options', target: req('avoidPinkyStretch'), label: lowerFirst(headings.avoidPinkyStretch), description: headings.avoidPinkyStretch, kind: bool },
      { name: 'shift-reach', group: 'options', target: req('shiftReach'), label: lowerFirst(headings.shiftReach), description: headings.shiftReach, kind: bool },
      { name: 'ease-swaps', group: 'options', target: req('easeSwaps'), label: lowerFirst(headings.easeSwaps), description: headings.easeSwaps, kind: bool },
      { name: 'separator', group: 'options', target: req('separator'), label: lowerFirst(headings.separator), description: said('separator', { separators: commas(separators) }), kind: { type: 'separator' } },
      { name: 'number', group: 'options', target: req('includeNumber'), label: lowerFirst(headings.includeNumber), description: said('number', { heading: headings.includeNumber }), kind: bool },
      { name: 'swaps', group: 'options', target: req('twists'), label: lowerFirst(headings.twists), description: said('swaps', { heading: headings.twists }), kind: int(0, L.maxTwists) },
      { name: 'initials', group: 'options', target: req('initials'), label: lowerFirst(headings.initials), description: said('initials'), kind: int(0, L.maxInitials) },
      { name: 'two-letter', group: 'options', target: req('shorthand'), label: lowerFirst(headings.shorthand), description: said('two-letter'), kind: int(0, L.maxShorthand) },
      { name: 'made-up', group: 'options', target: req('madeUp'), label: lowerFirst(headings.madeUp), description: said('made-up'), kind: int(0, L.maxMadeUp) },
      { name: 'glue', group: 'options', target: req('glue'), label: lowerFirst(headings.glue), description: said('glue'), kind: bool },
      // How every sentence is fitted to the rules: one drawn, or the user's own (typed or edited in the app, or --sentence).
      { name: 'shrink', group: 'sentence', target: sentence('shrink'), label: labelled('shrink'), description: said('shrink', { choices: commas(shrinkChoices().map((c) => (c.aliases.length ? plain('config.field.shrink.aliased', { id: c.id, aliases: commas(c.aliases), hint: asClause(c.hint) }) : c.id))) }), kind: { type: 'choice', choices: shrinkChoices() } },
      { name: 'shrink-from', group: 'sentence', target: sentence('shrinkFrom'), label: labelled('shrink-from'), description: said('shrink-from'), kind: int(L.shrinkFrom.min, L.shrinkFrom.max) },
      { name: 'target-length', group: 'sentence', target: sentence('targetLength'), label: labelled('target-length'), description: said('target-length'), kind: { type: 'target-length' } },
      { name: 'drop', group: 'sentence', target: sentence('allowDropping'), label: labelled('drop'), description: said('drop'), kind: bool },
      { name: 'small-initials', group: 'sentence', target: sentence('smallWordInitials'), label: labelled('small-initials'), description: said('small-initials'), kind: bool },
      { name: 'padding', group: 'sentence', target: sentence('padding'), label: labelled('padding'), description: said('padding'), kind: bool },
      { name: 'length-tag', group: 'sentence', target: sentence('lengthTag'), label: labelled('length-tag'), description: said('length-tag'), kind: { type: 'choice', choices: lengthTagChoices() } },
    ];
  });

/**
 * What the keys of a tep.yml's `output` section accept. The section is tep's
 * own and no part of a configuration, but a file tep config wrote has it:
 * said here once, so tep, which gives the keys their flags and help
 * (src/cli/fields.ts), and the package, which reads the file and leaves the
 * section out, check it the same way.
 */
export const outputKinds = () => derived('config.outputKinds', () => ({ count: int(limits().minCount, limits().maxCount), sort: { type: 'choice', choices: sortChoices() } }) satisfies Record<string, FieldKind>);

export const fieldNamed = (name: string) => configFields().find((f) => f.name === name);
export const reqField = (key: keyof Requirements) => configFields().find((f) => f.target.kind === 'req' && f.target.key === key);
export const fieldsIn = (group: FieldGroup) => configFields().filter((f) => f.group === group);

/** The config key path of a field: "rules.max-length". */
export const keyPath = (f: Pick<ConfigField<string, unknown>, 'group' | 'name'>) => `${f.group}.${f.name}`;

/** A value read, or why it cannot be: `asked` when the reason ends by asking which name was meant ("Did you mean x?"). */
export type Parsed<T> = { ok: true; value: T } | { ok: false; error: string; asked?: boolean };

/** The strength presets by id, with the bits each stands for. */
export const strengthNames = (): readonly { name: string; bits: number; label: string }[] => derived('config.strengthNames', () => strengthPresets().map((p) => ({ name: p.id, bits: p.bits, label: p.label })));
/** The presets' other names, with their bits: "master" for the strongest, short enough to type. */
const strengthAliases = () => derived('config.strengthAliases', () => new Map<string, number>(strengthPresets().flatMap((p) => p.aliases.map((a) => [a, p.bits] as const))));
/** Every name a strength preset is taken by, the aliases last. */
export const strengthInputs = (): readonly string[] => derived('config.strengthInputs', () => [...strengthNames().map((s) => s.name), ...strengthAliases().keys()]);

const describeChar = (c: string) => plain(c === ' ' ? 'config.char.space' : /[A-Za-z]/.test(c) ? 'config.char.letter' : /\d/.test(c) ? 'config.char.digit' : 'config.char.other', { c });

/**
 * Why `c` cannot be an allowed symbol or a separator symbol, or undefined
 * when it can. `spacesHow` says how spaces are allowed instead: by the key
 * and flag (config.symbol.spacesHow), or a front end's own words for it.
 */
export function symbolProblem(c: string, spacesHow?: string): string | undefined {
  if (c === ' ') return plain('config.symbol.space', { how: spacesHow ?? plain('config.symbol.spacesHow') });
  if (!isSymbol(c)) return plain('config.symbol.notSymbol', { char: describeChar(c) });
  if (!lookupKey(c)) return plain('config.symbol.offKeyboard', { c });
  return undefined;
}

/** The longest a value is quoted in a message; past it the rest is cut to "...". */
const MAX_SHOWN = 60;

/**
 * A value as a message quotes it: text in double quotes, anything else as
 * JSON. Never throws: a value that refers to itself is shown as "[circular]"
 * where it does, and a long one is cut short.
 */
export function shownValue(raw: unknown): string {
  let text: string;
  if (typeof raw === 'string') text = `"${raw}"`;
  else {
    const seen = new WeakSet<object>();
    try {
      text =
        JSON.stringify(raw, (_key, value: unknown) => {
          if (typeof value !== 'object' || value === null) return typeof value === 'bigint' ? String(value) : value;
          if (seen.has(value)) return '[circular]';
          seen.add(value);
          return value;
        }) ?? String(raw);
    } catch {
      text = Object.prototype.toString.call(raw);
    }
  }
  return text.length > MAX_SHOWN ? `${text.slice(0, MAX_SHOWN - 3)}...` : text;
}

/**
 * A value as written (a flag's text, or a YAML scalar) in the engine's
 * terms, or why it cannot be one. Messages say what was found and what is
 * expected, without the flag or key: the caller adds where it came from.
 * `spacesHow` is passed on to symbolProblem.
 */
export function parseValue(f: FieldOf, raw: unknown, spacesHow?: string): Parsed<unknown> {
  const shown = shownValue(raw);
  const fail = (error: string): Parsed<unknown> => ({ ok: false, error });
  /** A reason that ends with "Did you mean x?" when `near` is one. */
  const failAsking = (id: string, params: Record<string, string | number>, near: string): Parsed<unknown> => ({ ok: false, error: plain(id, { ...params, meant: near }), ...(near ? { asked: true } : {}) });
  /** The number written: a number as it is, or text that is all `digits`. */
  const numberAs = (digits: RegExp) => (typeof raw === 'number' ? raw : typeof raw === 'string' && digits.test(raw.trim()) ? Number(raw.trim()) : Number.NaN);
  const k = f.kind;
  switch (k.type) {
    case 'int': {
      const n = numberAs(/^-?\d+$/);
      if (!Number.isInteger(n)) return fail(plain('config.value.int.notWhole', { min: k.min, max: k.max, shown }));
      if (n < k.min || n > k.max) return fail(plain('config.value.int.range', { min: k.min, max: k.max, n }));
      return { ok: true, value: n };
    }
    case 'bool':
      return typeof raw === 'boolean' ? { ok: true, value: raw } : fail(plain('config.value.bool', { shown }));
    case 'choice': {
      const values = k.choices.map((c) => c.id);
      const typed = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
      const named = choiceNamed(k.choices, typed);
      if (named) return { ok: true, value: named.value };
      return failAsking('config.value.choice', { values: commas(values), shown }, meant(typed, values, 'clause'));
    }
    case 'symbols': {
      if (typeof raw !== 'string') return fail(plain('config.value.symbols.notText', { shown }));
      const seen = new Set<string>();
      for (const c of raw) {
        const problem = symbolProblem(c, spacesHow);
        if (problem) return fail(plain('config.value.symbols.cannotInclude', { char: describeChar(c), problem }));
        if (seen.has(c)) return fail(plain('config.value.symbols.twice', { c }));
        seen.add(c);
      }
      return { ok: true, value: raw };
    }
    case 'separator': {
      const named = separatorNames().find((s) => s.name === raw);
      if (named) return { ok: true, value: named.value };
      const names = separatorNames().map((s) => s.name);
      if (typeof raw !== 'string' || [...raw].length !== 1) return failAsking('config.value.separator.notOne', { names: commas(names), example: separatorExample(), shown }, meant(typeof raw === 'string' ? raw : '', names, 'clause'));
      const problem = symbolProblem(raw, spacesHow);
      return problem ? fail(plain('config.value.separator.notSymbol', { names: commas(names), problem })) : { ok: true, value: raw };
    }
    case 'strength': {
      const most = limits().maxTargetBits;
      const expected = (near = '') => failAsking('config.value.strength.expected', { names: commas(strengthNames().map((s) => s.name)), max: most, shown }, near);
      const named = typeof raw === 'string' ? (strengthNames().find((s) => s.name === raw)?.bits ?? strengthAliases().get(raw)) : undefined;
      if (named !== undefined) return { ok: true, value: named };
      const n = numberAs(/^\d+(\.\d+)?$/);
      if (typeof raw === 'string' && Number.isNaN(n)) return expected(meant(raw, strengthInputs(), 'clause'));
      if (!Number.isFinite(n)) return expected();
      if (n < 0 || n > most) return fail(plain('config.value.strength.range', { max: most, n }));
      return { ok: true, value: n };
    }
    case 'target-length': {
      if (raw === 'none' || raw === 'max' || raw === null) return { ok: true, value: null }; // none: toward the maximum length, as the app's "max" says
      const { min, max } = limits().targetLength;
      const n = numberAs(/^\d+$/);
      if (!Number.isInteger(n) || n < min || n > max) return fail(plain('config.value.targetLength', { min, max, shown }));
      return { ok: true, value: n };
    }
  }
}

/** A value in the engine's terms as it is written in a config file or on the command line. */
export function formatValue(f: FieldOf, value: unknown): string | number | boolean {
  switch (f.kind.type) {
    case 'separator':
      return separatorNames().find((s) => s.value === value)?.name ?? String(value);
    case 'choice':
      return f.kind.choices.find((c) => c.value === value)?.id ?? (value as string);
    case 'strength':
      return strengthNames().find((s) => s.bits === value)?.name ?? (value as number);
    case 'target-length':
      return value === null ? 'none' : (value as number);
    default:
      return value as string | number | boolean;
  }
}

/** A value as a phrase for messages: `12`, `a space`, `"!@#"`, `Everyday (40 bits)`, `on`. */
export function describeValue(f: FieldOf, value: unknown): string {
  switch (f.kind.type) {
    case 'bool':
      if (f.name === 'spaces') return plain(value ? 'config.describe.allowed' : 'config.describe.notAllowed');
      return plain(value ? 'config.describe.on' : 'config.describe.off');
    case 'separator':
      return value === 'auto' ? plain('config.describe.auto') : value === ' ' ? plain('config.char.space') : value === '' ? plain('config.describe.none') : plain('config.describe.quoted', { value: String(value) });
    case 'symbols':
      return value === '' ? plain('config.describe.none') : plain('config.describe.quoted', { value: String(value) });
    case 'strength': {
      const preset = strengthNames().find((s) => s.bits === value);
      return plain(preset ? 'config.describe.strengthPreset' : 'config.describe.bits', { label: preset?.label ?? '', bits: value as number });
    }
    case 'target-length':
      return value === null ? plain('config.describe.none') : String(value);
    case 'choice':
      return f.kind.choices.find((c) => c.value === value)?.label ?? String(value);
    default:
      return String(value);
  }
}

