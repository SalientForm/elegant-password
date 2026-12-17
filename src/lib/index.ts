// @salientform/elegant-passwords: the package's public API and its only
// entry (docs/decisions.md, "The core as a package"). Everything else in src/lib is internal and may
// change; these names are the package's promise. zxcvbn's reading is on
// its own entry (zxcvbnEntry.ts), so it loads only for a caller that uses it.
//
// Three parts (packages/core/README.md). The choices, to build a form: the
// modes, the presets and every setting, in the configuration's own
// vocabulary (kebab-case keys, named values), never the engine's, derived
// from the lists the web app and tep show, so none can disagree with them;
// plain, frozen data. Reading and resolving a configuration: checked with
// the schema, layered over the defaults, then checked as requirements, every
// problem naming the config keys at fault and nothing fixed to fit; the
// result's settings are opaque and go to `generate`. Generating from those
// settings, and scoring a password already made: the same shared calls the
// web app and tep make (inputsFor, runInputs and presentSuggestions to
// generate, scoreCold and the strength figures to score, scoreReadings to
// read the scores).

import { APP_MODES as APP_MODE_LIST, SEPARATOR_KINDS } from './choices';
import { checkConfig } from './config/check';
import { APP_MODE_NAMES, fieldsIn, FIELDS as CONFIG_FIELDS, formatValue, keyPath, lookup, MODE_NAMES, OUTPUT_KINDS, reqField, SEPARATOR_NAMES, SITE_NAMES, slugOf, STRENGTH_NAMES, type ConfigField } from './config/fields';
import { CONFIG_VERSION, configToJson, configToText, type Config, type ConfigValue } from './config/json';
import { changedOptions, configLayer, emptyLayer, layerSettings, unusedNote } from './config/resolve';
import { configFromYaml as readYaml } from './config/yaml';
import { configProblems, drawProblems, warningsOf } from './consistency';
import { DEFAULT_TYPING_MODE, TYPING_MODES as TYPING_MODE_LIST, type TypingMode } from './difficulty';
import { runInputs } from './engine';
import { TARGET_LENGTH_RANGE } from './fromSentence';
import { DEFAULT_REQUIREMENTS, STRENGTH_PRESETS as STRENGTH_PRESET_LIST, type GeneratedSentence, type RequirementCheck, type Requirements } from './generate';
import { DEFAULT_SORT, inputsFor, presentSuggestions, type GenerationSettings } from './pipeline';
import { passwordScores, scoreReadings, type Band, type Reading, type ScoreReadings } from './readings';
import { mergeParsedRules, parseRuleText, rulesTextLengthProblem } from './ruleText';
import { rulesOf } from './sitePresets';
import { capitalise, sentenceProblem } from './text';
import { MAX_COUNT, MAX_LENGTH, MAX_MADE_HINT_LENGTH, MAX_TARGET_BITS, MIN_COUNT } from './validation';

export { CONFIG_VERSION };
export type { Band, Config, ConfigValue, Reading, RequirementCheck };

// The catalogue: the data the core reads (word lists, presets, messages...). The bundled English one is read unless
// the caller installs another; the constants below describe the bundled one.
export { CatalogError, loadCatalog, useCatalog, type Catalog, type CatalogParts, type CatalogProblem, type PartFiles } from './catalog';

/** Freeze plain data all the way down: a caller cannot change the package's lists by accident. */
function frozen<T>(value: T): T {
  if (value && typeof value === 'object') {
    for (const v of Object.values(value)) frozen(v);
    Object.freeze(value);
  }
  return value;
}

/** An app mode or a typing mode: its name in a configuration, its label, and a sentence about it. */
export interface ModeChoice {
  name: string;
  label: string;
  description: string;
}

export const APP_MODES: readonly ModeChoice[] = frozen(
  APP_MODE_NAMES.map((m) => ({ name: m.name, label: m.label, description: APP_MODE_LIST.find((a) => a.id === m.value)!.hint })),
);

export const TYPING_MODES: readonly ModeChoice[] = frozen(
  MODE_NAMES.map((m) => ({ name: m.name, label: m.label, description: TYPING_MODE_LIST.find((t) => t.id === m.value)!.hint })),
);

export interface SitePresetChoice {
  name: string;
  label: string;
  /** A few words under the label: "8-16, !@#$%&*". */
  note: string;
  /** Every rule's value, by key, as a configuration's `rules` states it. */
  rules: Record<string, ConfigValue>;
}

export const SITE_PRESETS: readonly SitePresetChoice[] = frozen(
  SITE_NAMES.map((s) => ({
    name: s.name,
    label: s.label,
    note: s.value.note,
    rules: Object.fromEntries(fieldsIn('rules').map((f) => [f.name, formatValue(f, s.value.rules[f.target.key as keyof typeof s.value.rules])])),
  })),
);

export interface StrengthPresetChoice {
  /** Its name as `options.strength` takes it: "very-strong". */
  name: string;
  label: string;
  bits: number;
  /** What it suits. */
  hint: string;
}

export const STRENGTH_PRESETS: readonly StrengthPresetChoice[] = frozen(
  STRENGTH_PRESET_LIST.map((p) => ({ name: slugOf(p.label), label: p.label, bits: p.bits, hint: p.hint })),
);

/** One value a setting may take from a list: its name in a configuration, its label, and a sentence about it. */
export interface ValueChoice {
  value: string;
  label: string;
  hint: string;
}

/** A setting a configuration can hold. */
export interface Field {
  /** Its key path: "rules.max-length". */
  key: string;
  section: 'rules' | 'options' | 'sentence';
  /** Its key within the section: "max-length". */
  name: string;
  /** How a form names it: "Maximum length". */
  label: string;
  /** One line about it. */
  description: string;
  /**
   * What it holds. int: a whole number from `min` to `max`. bool: true or
   * false. choice: one of `choices`. symbols: keyboard symbols as one
   * string, each once, "" for none. separator: one of `choices`, or one
   * symbol. strength: one of `choices`, or bits from `min` to `max`.
   * target-length: one of `choices` ("none"), or a whole number from `min`
   * to `max`.
   */
  kind: 'int' | 'bool' | 'choice' | 'symbols' | 'separator' | 'strength' | 'target-length';
  min?: number;
  max?: number;
  choices?: ValueChoice[];
  /** The value when a configuration leaves it out (the default typing mode's, for an option). */
  default: ConfigValue;
}

/** Every setting with nothing stated: the defaults, the default typing mode's options among them. */
const DEFAULTS = (() => {
  const layered = layerSettings(undefined, emptyLayer());
  if (!layered.ok) throw new Error('the defaults cannot be layered');
  return { ...layered.req, ...layered.sentenceOptions } as unknown as Record<string, unknown>;
})();

function fieldOf(f: ConfigField): Field {
  const k = f.kind;
  const range = (min: number, max: number) => ({ min, max });
  const shape: Pick<Field, 'kind' | 'min' | 'max' | 'choices'> =
    k.type === 'int'
      ? { kind: 'int', ...range(k.min, k.max) }
      : k.type === 'choice'
        ? { kind: 'choice', choices: k.choices.map((c) => ({ value: c.value, label: c.label, hint: c.hint })) }
        : k.type === 'separator'
          ? { kind: 'separator', choices: SEPARATOR_NAMES.map((s) => ({ value: s.name, label: SEPARATOR_KINDS.find((c) => c.value === s.value)!.label, hint: SEPARATOR_KINDS.find((c) => c.value === s.value)!.hint })) }
          : k.type === 'strength'
            ? { kind: 'strength', ...range(0, MAX_TARGET_BITS), choices: STRENGTH_NAMES.map((s) => ({ value: s.name, label: s.label, hint: STRENGTH_PRESET_LIST.find((p) => p.label === s.label)!.hint })) }
            : k.type === 'target-length'
              ? { kind: 'target-length', ...range(TARGET_LENGTH_RANGE.min, TARGET_LENGTH_RANGE.max), choices: [{ value: 'none', label: 'None', hint: 'Toward the maximum length' }] }
              : { kind: k.type };
  return {
    key: `${f.group}.${f.name}`,
    section: f.group,
    name: f.name,
    label: capitalise(f.label),
    description: f.description,
    ...shape,
    default: formatValue(f, DEFAULTS[f.target.key]),
  };
}

export const FIELDS: readonly Field[] = frozen(CONFIG_FIELDS.map(fieldOf));

/** The configuration that states nothing but its version: every setting takes its default. */
export const DEFAULT_CONFIG: Readonly<Config> = frozen(configToJson({ rules: {}, options: 'preset', sentence: {} }));

/** A problem or a warning: the config keys it is about ("rules.max-length"), none for the configuration as a whole, and why. */
export interface Message {
  keys: string[];
  message: string;
}

/** Something that stops a configuration, or a sentence, from making passwords. */
export type Problem = Message;

declare const settingsBrand: unique symbol;
/** A resolved configuration, for `generate`. Plain data, safe to keep and to send between threads; opaque to the caller. */
export type Settings = { readonly [settingsBrand]: true };

/** What Settings holds. */
type SettingsData = Omit<GenerationSettings, 'sentence'> & { typingMode: TypingMode };

export type Resolved =
  | {
      ok: true;
      settings: Settings;
      /** Worth saying, but passwords can be made: no sentence can be drawn to fit the rules exactly (the nearest is drawn and fitted), a strength target out of reach, an option the typing mode has no use for. */
      warnings: Message[];
      /** What the reading took as it is: a version 1 configuration read as version 2. */
      notes: string[];
      /** The `options` keys whose values differ from the typing mode's own: the mode, changed by hand. */
      changed: string[];
    }
  | { ok: false; problems: Problem[] };

/** Where a value came from: the key that states it. */
type Stated = { kind: 'key'; key: string };

/**
 * Check a configuration (its JSON form, or `configFromYaml`'s), layer it
 * over the defaults and check what it stands for. Every problem comes back
 * at once; a warning does not stop it.
 */
export function resolveConfig(config: unknown): Resolved {
  const checked = checkConfig(config);
  if (!checked.ok) return { ok: false, problems: checked.problems.map((p) => ({ keys: p.path.length ? [p.path.join('.')] : [], message: p.message })) };
  const model = checked.config;

  const layered = layerSettings<Stated>(configLayer(model, (key) => ({ kind: 'key', key } as Stated)), emptyLayer());
  if (!layered.ok) throw new Error('a configuration holds no rules text'); // never: only tep's flags do
  const { req, typingMode } = layered;
  const keysOf = (fields: readonly (keyof Requirements)[]) => [...new Set(fields.flatMap((k) => (reqField(k) ? [keyPath(reqField(k)!)] : [])))];

  // Refused only for what holds whatever the sentence: the rules. What stops a sentence being drawn to fit is a warning: generate draws the nearest and fits it.
  const problems = configProblems(req);
  if (problems.length) return { ok: false, problems: problems.map((p) => ({ keys: keysOf(p.fields), message: p.message })) };

  const warnings: Message[] = [
    ...drawProblems(req).map((p) => ({ keys: keysOf(p.fields), message: `No sentence the tool draws fits these rules exactly, so generate draws the nearest one and fits it. ${p.message}` })),
    ...warningsOf(req).map((w) => ({ keys: keysOf(['targetBits', 'maxLength']), message: w.message })),
    ...layered.unused.filter((u) => u.source.kind === 'key').map((u) => ({ keys: [keyPath(u.field)], message: unusedNote(keyPath(u.field), u, typingMode) })),
  ];
  const notes = (config as { version?: unknown }).version === 1 ? ['This is a version 1 configuration: its mode was read as typing-mode. Written again, it is version 2.'] : [];
  const settings: SettingsData = { req, sentenceOptions: layered.sentenceOptions, mappingSettings: layered.mappingSettings, typingMode };
  return { ok: true, settings: settings as unknown as Settings, warnings, notes, changed: changedOptions(req, typingMode) };
}

/**
 * A site's sign-up text read as `rules` values, ready to merge into a
 * configuration's rules. Symbols it rules out are taken from the default
 * allowed set. A rule it states that cannot be kept is named in
 * `unsupported` and left out; past the length cap none of it is read.
 */
export function readRulesText(text: string): { rules: Record<string, ConfigValue>; understood: string[]; unsupported: string[] } {
  const tooLong = rulesTextLengthProblem(text);
  if (tooLong) return { rules: {}, understood: [], unsupported: [tooLong] };
  const parsed = parseRuleText(text);
  const merged = mergeParsedRules(rulesOf(DEFAULT_REQUIREMENTS), parsed);
  const rules = Object.fromEntries(merged.fields.map((key) => [reqField(key)!.name, formatValue(reqField(key)!, merged.rules[key])]));
  return { rules, understood: parsed.understood, unsupported: parsed.unsupported };
}

/** A configuration as YAML text with comments, as tep config writes it, at the current version. Throws a TypeError naming every problem when it is not a valid configuration. */
export function configToYaml(config: Config): string {
  const checked = checkConfig(config);
  if (!checked.ok) throw new TypeError(`not a valid configuration: ${checked.problems.map((p) => p.message).join(' ')}`);
  return configToText(checked.config);
}

/** tep's own section of a tep.yml, by name with its fields, as the reader takes a front end's sections. */
const TEP_SECTIONS = { output: Object.entries(OUTPUT_KINDS).map(([name, kind]) => ({ name, kind })) };

/**
 * A configuration read from YAML text, as its JSON form at the current
 * version, or every problem with its line. The text may be a tep.yml as
 * tep config writes it: its `output` section, tep's own, is checked as tep
 * checks it and left out, since a configuration has none.
 */
export function configFromYaml(text: string): { ok: true; config: Config } | { ok: false; problems: { path?: string; line: number; message: string }[] } {
  const read = readYaml(text, TEP_SECTIONS);
  if (read.ok) return { ok: true, config: configToJson(read.config) };
  return { ok: false, problems: read.problems.map((p) => ({ ...(p.path ? { path: p.path } : {}), line: p.line, message: p.message })) };
}

/** A password's four readings: Strength, Raw, Difficulty (for a typing mode) and Memorability, each with its figure, colour band and sentence. */
export type Readings = ScoreReadings;

declare const drawnBrand: unique symbol;
/**
 * A made-up sentence a previous outcome drew: pass it back to keep it, for
 * Refresh. `text` is the sentence to show. Plain data; the rest of it is
 * the package's own.
 */
export type DrawnSentence = { readonly text: string; readonly [drawnBrand]: true };

/** What a DrawnSentence holds. */
type DrawnData = GeneratedSentence & { text: string };

export interface Suggestion {
  password: string;
  /** What to remember: the sentence it was made from. */
  hint: string;
  /** Each of the site's rules, whether it is met, and how. */
  checks: RequirementCheck[];
  readings: Readings;
  /**
   * Its bits for an attacker who knows this tool and the swaps in force,
   * counted from the password and its hint, for every sentence: drawing,
   * fitting and the swaps all count. Can be below the outcome's drawnBits,
   * since fitting may take letters away.
   */
  bits: number;
}

export type Outcome =
  | {
      ok: true;
      /** The drawn sentence, to pass back to keep it; absent for the user's own. */
      sentence?: DrawnSentence;
      /**
       * The exact bits of drawing the sentence, for an attacker who knows
       * this tool and these settings: the sentence's share, before fitting.
       * Present when the sentence was drawn (the nearest sentence included,
       * counted under the rules it was drawn for), or kept and its shape
       * still fits the rules (the kept nearest sentence: those it was drawn
       * for); absent for the user's own sentence.
       */
      drawnBits?: number;
      suggestions: Suggestion[];
      warnings: string[];
    }
  | { ok: false; problem: Problem };

export interface GenerateRequest {
  /**
   * Absent: draw a made-up sentence (the nearest, with a warning, when none
   * fits the rules exactly). A DrawnSentence: keep it, fitted to the rules
   * as they are now. A string: the user's own sentence, or a drawn one they
   * edited. Every sentence is fitted with every option.
   */
  sentence?: DrawnSentence | string;
  /** How many passwords, 1 to 20; 1 when left out. */
  count?: number;
}

const failed = (message: string, keys: string[] = []): Outcome => ({ ok: false, problem: { keys, message } });

const isDrawn = (x: unknown): x is DrawnData => {
  const d = x as Partial<DrawnData> | null;
  return !!d && typeof d === 'object' && Array.isArray(d.slots) && Array.isArray(d.words) && d.slots.length === d.words.length && d.words.every((w) => typeof w === 'string');
};

/**
 * Passwords from settings `resolveConfig` gave. One engine: a sentence is
 * drawn (or kept, or the user's own), then fitted to the rules with every
 * option, the same for every sentence. Every suggestion has its bits;
 * a drawn sentence also gives the draw's exact bits (`drawnBits`). Never
 * throws for the settings: a count or sentence that cannot be used, or a
 * sentence that cannot be fitted, comes back as a problem.
 */
export function generate(settings: Settings, request: GenerateRequest = {}): Outcome {
  const { req, sentenceOptions, mappingSettings, typingMode } = settings as unknown as SettingsData;
  const count = request.count ?? 1;
  if (!Number.isInteger(count) || count < MIN_COUNT || count > MAX_COUNT) return failed(`count must be a whole number from ${MIN_COUNT} to ${MAX_COUNT}; found ${String(count)}.`);

  const given = request.sentence;
  const own = typeof given === 'string' ? given : undefined;
  if (own !== undefined) {
    const problem = sentenceProblem(own);
    if (problem) return failed(problem);
  } else if (given !== undefined && !isDrawn(given)) {
    return failed('sentence must be a string, or a DrawnSentence from an earlier outcome.');
  }
  const drawn = own === undefined && given !== undefined ? (given as unknown as DrawnData) : null;

  const generation: GenerationSettings = { req: { ...req, count }, sentence: own ?? '', sentenceOptions, mappingSettings };
  const outcome = runInputs(inputsFor(generation, drawn ? { slots: [...drawn.slots], words: [...drawn.words] } : null));
  if (!outcome.ok) return failed(outcome.error);

  const suggestions = presentSuggestions(outcome.suggestions, typingMode, DEFAULT_SORT).map(
    (s): Suggestion => ({
      password: s.password,
      hint: s.hint,
      checks: s.checks.map((c) => ({ ...c })),
      readings: scoreReadings(s),
      bits: s.bits,
    }),
  );
  const sentence = outcome.generated ? ({ slots: [...outcome.generated.slots], words: [...outcome.generated.words], text: outcome.generated.words.join(' ') } satisfies DrawnData as unknown as DrawnSentence) : undefined;
  return { ok: true, ...(sentence ? { sentence } : {}), ...(outcome.plan ? { drawnBits: outcome.plan.bits } : {}), suggestions, warnings: [...outcome.warnings] };
}

/**
 * A password's readings from the password and its hint alone, as My list
 * scores a saved one, so it reads the same in a year. Difficulty is for
 * `typingMode` (a typing mode's name), ten-finger when left out. With no
 * hint, Memorability has nothing to compare with. Throws a RangeError for
 * a typing mode that does not exist, and for a password longer than the
 * front ends' fields hold (128 characters, as UTF-16 units) or a hint
 * longer than `generate` ever returns (768: the 512 of a sentence and what
 * fitting adds): scoring is quadratic in places, so no length is left open
 * (docs/decisions.md, "Limits and caches").
 */
export function scorePassword(password: string, hint: string, typingMode?: string): Readings {
  if (password.length > MAX_LENGTH) throw new RangeError(`The password is ${password.length} characters; ${MAX_LENGTH} is the most this tool scores.`);
  if (hint?.length > MAX_MADE_HINT_LENGTH) throw new RangeError(`The hint is ${hint.length} characters; ${MAX_MADE_HINT_LENGTH} is the most this tool takes.`);
  const found = typingMode === undefined ? undefined : lookup('typing mode', MODE_NAMES, typingMode);
  if (found && !found.ok) throw new RangeError(found.error);
  return scoreReadings(passwordScores(password, hint, found?.value ?? DEFAULT_TYPING_MODE));
}
