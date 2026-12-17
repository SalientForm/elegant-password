// Every setting tep can take, once: the core's configuration settings
// (src/lib/config/fields.ts) and tep's own output settings, each with its
// flag, its key in a config file, its label, what values it accepts, and how
// a value reads back. Flags, the config schema, help, error messages, the
// wizard and the Fun page's CLI prompt all read this table, so none of them
// can disagree with another. With it, the rest of what tep adds to the
// core's configuration: the flags that are not settings, and a config
// file's contents and text with the output section. Pure.

import { SORT_CHOICES } from '../lib/choices';
import {
  FIELDS as CONFIG_FIELDS,
  MODE_NAMES,
  OUTPUT_KINDS,
  SITE_NAMES,
  type ConfigField,
  type FieldGroup as ConfigGroup,
  type FieldTarget as ConfigTarget,
} from '../lib/config/fields';
import { configToText, emptyModel as emptyConfigModel, sectionLines, type ConfigModel as CoreConfigModel } from '../lib/config/json';
import { MAX_RULES_TEXT_LENGTH } from '../lib/ruleText';
import { DEFAULT_SORT } from '../lib/pipeline';
import { lowerFirst, wordList } from '../lib/text';
import { FIELD_LABELS, MAX_COUNT, MIN_COUNT } from '../lib/validation';

// Parsing, formatting and describing a value, the key path, the names and "did you mean" are the core's, for tep's settings too.
export {
  APP_MODE_NAMES,
  closest,
  describeValue,
  formatValue,
  keyPath,
  lookup,
  meant,
  MODE_NAMES,
  modeName,
  parseValue,
  reqField,
  SEPARATOR_NAMES,
  shownValue,
  SITE_NAMES,
  siteName,
  STRENGTH_INPUTS,
  STRENGTH_NAMES,
  symbolProblem,
  type ConfigField,
  type FieldKind,
  type Named,
} from '../lib/config/fields';

/** Where a setting lives in a config file: the core's sections and tep's output. */
export type FieldGroup = ConfigGroup | 'output';

/** What a setting holds in the engine's terms, or in tep's output. */
export type FieldTarget = ConfigTarget | { kind: 'output'; key: 'count' | 'sort' };

export type CliField = ConfigField<FieldGroup, FieldTarget>;

/** How many passwords tep g makes when the count is not set: at a terminal, and when its output is piped. */
export const COUNT_AT_TERMINAL = 5;
export const COUNT_PIPED = 1;

/** The orders, the default first, each with what it puts first: "difficulty (easiest to type first)". */
const SORT_ORDERS = [...SORT_CHOICES].sort((a, b) => Number(b.value === DEFAULT_SORT) - Number(a.value === DEFAULT_SORT));
/** What the default order puts first, as a phrase: "easiest to type first". */
export const DEFAULT_SORT_HINT = lowerFirst(SORT_CHOICES.find((c) => c.value === DEFAULT_SORT)!.hint);

export const FIELDS: readonly CliField[] = [
  ...CONFIG_FIELDS,
  // Output.
  { name: 'count', group: 'output', target: { kind: 'output', key: 'count' }, label: FIELD_LABELS.count, description: `How many passwords (${MIN_COUNT}-${MAX_COUNT}); ${COUNT_AT_TERMINAL} at a terminal, ${COUNT_PIPED} when piped`, kind: OUTPUT_KINDS.count },
  { name: 'sort', group: 'output', target: { kind: 'output', key: 'sort' }, label: 'order', description: `Order: ${wordList(SORT_ORDERS.map((c) => `${c.value} (${lowerFirst(c.hint)})`))}`, kind: OUTPUT_KINDS.sort },
];

export const fieldNamed = (name: string) => FIELDS.find((f) => f.name === name);
export const fieldsIn = (group: FieldGroup) => FIELDS.filter((f) => f.group === group);

/** Short forms of the settings' flags: -n for --count. */
export const SHORT_SETTINGS: Record<string, string> = { count: 'n' };

/** The flags of tep g that are not settings, with what each takes, for help and for messages. */
export const META_FLAGS = [
  { name: 'config', short: 'c', value: '<file>', description: 'Read settings from this config file instead of ./tep.yml' },
  { name: 'no-config', value: '', description: 'Read no config file, not even ./tep.yml' },
  { name: 'typing-mode', short: 'm', value: '<mode>', description: `Typing mode: ${MODE_NAMES.map((m) => m.name).join(', ')}; fills in the options that suit it` },
  { name: 'site', short: 's', value: '<preset>', description: `Site rules preset: ${SITE_NAMES.map((s) => s.name).join(', ')}` },
  { name: 'rules', value: '<text>', description: `The site's rules as written on its sign-up form ("8-20 characters, one number"), at most ${MAX_RULES_TEXT_LENGTH} characters` },
  { name: 'sentence', value: '-', description: 'Use your own sentence, read from stdin (or typed, hidden, at a terminal)' },
  { name: 'format', short: 'f', value: '<format>', description: 'table (at a terminal), plain (piped: passwords only) or json' },
  { name: 'copy', value: '', description: 'Also copy the first password to the clipboard' },
  { name: 'explain', value: '', description: 'Say why each password is what it is: words, swaps, rules met' },
  { name: 'no-color', value: '', description: 'No colour (also when NO_COLOR is set or output is not a terminal)' },
  { name: 'quiet', short: 'q', value: '', description: 'No warnings or notes on stderr' },
  { name: 'help', short: 'h', value: '', description: 'This help' },
] as const;

/** A config file's contents in the engine's terms: the core's configuration and tep's own output section. Only what the file states. */
export interface ConfigModel extends CoreConfigModel {
  output: Record<string, unknown>;
}

export const emptyModel = (): ConfigModel => ({ ...emptyConfigModel(), output: {} });

/** A config file's text, the core's writer (src/lib/config/json.ts) in tep's words: header, then each section with a comment saying what it is, tep's output section after the options. Sections the model does not state are left out. */
export function serializeConfig(model: ConfigModel, today: string): string {
  const output = sectionLines('output', fieldsIn('output'), model.output);
  return configToText(model, {
    header: [`tep config, written by \`tep config\` on ${today}.`, 'Run `tep g` in this directory, or `tep g -c <this file>`. Edit it by hand or run `tep config` again.'],
    presetNote: (label) => `the ${label} options as tep sets them, now and as they change`,
    afterOptions: output.length ? ['', ...output] : [],
  });
}
