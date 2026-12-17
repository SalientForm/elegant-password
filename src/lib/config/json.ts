// A configuration: its format's version, its contents in the engine's terms
// (the model: what a tep.yml, a saved web configuration or a package caller
// states, and nothing more) and the model as plain data, its JSON form: the
// object a tep.yml describes, in the file's own vocabulary (kebab-case keys,
// named values), always the current version. What a saved web
// configuration, a My list entry and a package caller hold. checkConfig
// (check.ts) reads it back. Pure: the readers, the writer, tep's wizard and
// the Fun page's CLI prompt share it.

import type { AppMode } from '../appModes';
import type { TypingMode } from '../difficulty';
import type { MappingSettings } from '../mappingSettings';
import { fieldsIn, formatValue, type FieldGroup } from './fields';
import { appModeName, modeName } from './names';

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
