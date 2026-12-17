// A configuration: its format's version, its contents in the engine's terms
// (the model: what a tep.yml, a saved web configuration or a package caller
// states, and nothing more) and the model written out. As plain data, its
// JSON form: the object a tep.yml describes, in the file's own vocabulary
// (kebab-case keys, named values), always the current version; what a saved
// web configuration, a My list entry and a package caller hold, and
// checkConfig (check.ts) reads back. And as YAML text: each section with a
// comment saying what it is, symbols always quoted, with no YAML library and
// no file system; a front end words the comments its own way (tep names its
// commands) and may add sections of its own after the options (tep's
// output). Pure: the readers, tep's wizard and the Fun page's CLI prompt
// share it.

import { DEFAULT_APP_MODE, type AppMode } from '../appModes';
import { DEFAULT_TYPING_MODE, type TypingMode } from '../difficulty';
import type { MappingSettings } from '../mappingSettings';
import { modeLabel } from '../modeProfiles';
import { APP_MODE_NAMES, appModeName, fieldsIn, formatValue, MODE_NAMES, modeName, SITE_NAMES, type FieldGroup, type FieldOf } from './fields';

// The configuration format's version: a configuration says which it is.
// Version 2 renamed version 1's mode to typing-mode and added app-mode; both
// are read, and only version 2 is written.
export const CONFIG_VERSION = 2;
/** The versions a configuration may state, oldest first. */
export const READ_VERSIONS: readonly number[] = [1, 2];
/** The versions read, as a message says them: "versions 1 and 2". */
export const VERSIONS_READ = READ_VERSIONS.length === 1 ? `version ${READ_VERSIONS[0]}` : `versions ${READ_VERSIONS.slice(0, -1).join(', ')} and ${READ_VERSIONS.at(-1)}`;
/** A configuration is a few hundred bytes; anything this big is the wrong file. tep checks a file's size before reading it, configFromYaml a text's before parsing it. */
export const MAX_CONFIG_BYTES = 64 * 1024;

/** A configuration's contents in the engine's terms. Only what it states. */
export interface ConfigModel {
  appMode?: AppMode;
  typingMode?: TypingMode;
  /** A site preset's name. */
  site?: string;
  /** Rule values by field name, over the site preset. */
  rules: Record<string, unknown>;
  /** 'preset': the typing mode's preset as it is, now and as it changes. Otherwise option values by field name, over the preset. */
  options: 'preset' | Record<string, unknown>;
  sentence: Record<string, unknown>;
  swaps?: MappingSettings;
}

export const emptyModel = (): ConfigModel => ({ rules: {}, options: 'preset', sentence: {} });

/** A value as a configuration states it: a name, a number, true or false, or symbols. */
export type ConfigValue = string | number | boolean;

/** A configuration in its JSON form. Every key but `version` may be left out, and takes the default. */
export interface Config {
  version: number;
  /** An app mode's name: "sentences". */
  'app-mode'?: string;
  /** A typing mode's name: "ten-finger". */
  'typing-mode'?: string;
  /** A site preset's name: "short-max-16". */
  site?: string;
  /** Rule values by key, over the site preset. */
  rules?: Record<string, ConfigValue>;
  /** "preset": the typing mode's own options. Otherwise option values by key, over them. */
  options?: 'preset' | Record<string, ConfigValue>;
  /** How the sentence is fitted, drawn or the user's own. */
  sentence?: Record<string, ConfigValue>;
  /** Built-in swaps switched off ("o>0"), and the user's own. */
  swaps?: { off?: string[]; custom?: { from: string; to: string }[] };
}

/** The values of one section in the configuration's vocabulary. */
function sectionOf(group: FieldGroup, values: Record<string, unknown>): Record<string, ConfigValue> {
  const out: Record<string, ConfigValue> = {};
  for (const f of fieldsIn(group)) if (f.name in values) out[f.name] = formatValue(f, values[f.name]);
  return out;
}

/** A model as plain data, at the current version. Sections it does not state are left out. */
export function configToJson(model: ConfigModel): Config {
  const config: Config = { version: CONFIG_VERSION };
  if (model.appMode) config['app-mode'] = appModeName(model.appMode);
  if (model.typingMode) config['typing-mode'] = modeName(model.typingMode);
  if (model.site) config.site = model.site;
  if (Object.keys(model.rules).length) config.rules = sectionOf('rules', model.rules);
  if (model.options !== 'preset') config.options = sectionOf('options', model.options);
  if (Object.keys(model.sentence).length) config.sentence = sectionOf('sentence', model.sentence);
  if (model.swaps && (model.swaps.disabled.length || model.swaps.custom.length)) {
    config.swaps = {
      ...(model.swaps.disabled.length ? { off: [...model.swaps.disabled] } : {}),
      ...(model.swaps.custom.length ? { custom: model.swaps.custom.map((m) => ({ from: m.from, to: m.to })) } : {}),
    };
  }
  return config;
}

// ---------------------------------------------------------------- as YAML text

/** How a front end words the comments, and what it adds. */
export interface TextWording {
  /** Comment lines before `version`, each without its "# ". */
  header: readonly string[];
  /** The comment after `options: preset`, given the typing mode's label. */
  presetNote: (modeLabel: string) => string;
  /** Lines added after the options, as YAML (tep's output section). */
  afterOptions?: readonly string[];
}

/** The comment on the sentence section: its keys fit every sentence, drawn or the user's own. */
const SENTENCE_NOTE = 'how every sentence is fitted to the rules';

export const DEFAULT_WORDING: TextWording = {
  header: [],
  presetNote: (label) => `the ${label} options as Elegant Passwords sets them, now and as they change`,
};

/**
 * A scalar as YAML: names, numbers and booleans as they are, anything else
 * in double quotes (JSON's quoting is valid YAML), so no symbol is ever read
 * as YAML syntax: allowed symbols and a separator symbol are always quoted.
 * A string that starts with a digit is quoted too: a swap to "0" written
 * bare would read back as the number 0.
 */
const scalar = (v: unknown) => (typeof v === 'number' || typeof v === 'boolean' || (typeof v === 'string' && /^[a-z][a-z0-9-]*$/.test(v) && !['true', 'false', 'null', 'yes', 'no', 'on', 'off'].includes(v)) ? String(v) : JSON.stringify(v));
const pad = (s: string, width = 28) => (s.length >= width ? `${s} ` : s.padEnd(width));

/** The configuration's text: header, then each section with a comment saying what it is. Sections the model does not state are left out. */
export function configToText(model: ConfigModel, wording: TextWording = DEFAULT_WORDING): string {
  const out: string[] = [...wording.header.map((line) => `# ${line}`), `version: ${CONFIG_VERSION}`];
  const mode = model.typingMode ?? DEFAULT_TYPING_MODE;
  out.push(
    `${pad(`app-mode: ${scalar(appModeName(model.appMode ?? DEFAULT_APP_MODE))}`)}# ${APP_MODE_NAMES.map((m) => m.name).join(' | ')}`,
    `${pad(`typing-mode: ${scalar(modeName(mode))}`)}# ${MODE_NAMES.map((m) => m.name).join(' | ')}`,
    '',
  );

  if (model.site) {
    const preset = SITE_NAMES.find((s) => s.name === model.site)!.value;
    out.push(`${pad(`site: ${scalar(model.site)}`)}# ${preset.note}${Object.keys(model.rules).length ? '; rules below replace its values' : ''}`);
  }
  out.push(...sectionLines('rules', fieldsIn('rules'), model.rules, model.site ? undefined : 'the site\'s rules'));

  if (model.options === 'preset') {
    out.push('', `${pad('options: preset')}# ${wording.presetNote(modeLabel(mode))}`);
  } else {
    out.push('', ...sectionLines('options', fieldsIn('options'), model.options, `set one by one; the ${modeLabel(mode)} preset fills in any left out`));
  }
  out.push(...(wording.afterOptions ?? []));
  if (Object.keys(model.sentence).length) {
    out.push('', ...sectionLines('sentence', fieldsIn('sentence'), model.sentence, SENTENCE_NOTE));
  }
  if (model.swaps && (model.swaps.disabled.length || model.swaps.custom.length)) {
    out.push('', 'swaps:');
    if (model.swaps.disabled.length) out.push(`  off: [${model.swaps.disabled.map(scalar).join(', ')}]`);
    if (model.swaps.custom.length) {
      out.push('  custom:');
      for (const m of model.swaps.custom) out.push(`    - { from: ${scalar(m.from)}, to: ${scalar(m.to)} }`);
    }
  }
  return `${out.join('\n')}\n`;
}

/** A section's lines: its key, with a comment when given, then each of its fields the values state. None when it states none. */
export function sectionLines(group: string, fields: readonly FieldOf[], values: Record<string, unknown>, comment?: string): string[] {
  const stated = fields.filter((f) => f.name in values);
  if (!stated.length) return [];
  return [comment ? `${pad(`${group}:`)}# ${comment}` : `${group}:`, ...stated.map((f) => `  ${f.name}: ${scalar(formatValue(f, values[f.name]))}`)];
}
