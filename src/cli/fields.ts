// Every setting tep can take, once: the core's configuration settings
// (src/lib/config/fields.ts) and tep's own output settings, each with its
// flag, its key in a config file, its label, what values it accepts, and how
// a value reads back. Flags, the config schema, help, error messages, the
// wizard and the Fun page's CLI prompt all read this table, so none of them
// can disagree with another. With it, the rest of what tep adds to the
// core's configuration: the flags that are not settings, and a config
// file's contents and text with the output section. Pure.

import { sortChoices } from '../lib/choices';
import { catalog, derived, limits } from '../lib/catalog';
import {
  configFields,
  modeNames,
  outputKinds,
  siteNames,
  type ConfigField,
  type FieldGroup as ConfigGroup,
  type FieldTarget as ConfigTarget,
} from '../lib/config/fields';
import { configToText, emptyModel as emptyConfigModel, sectionLines, type ConfigModel as CoreConfigModel } from '../lib/config/json';
import { defaultSort } from '../lib/pipeline';
import { commas, plain } from '../lib/messages';
import { lowerFirst } from '../lib/text';
import { fieldLabels } from '../lib/validation';

// Parsing, formatting and describing a value, the key path, the names and "did you mean" are the core's, for tep's settings too.
export {
  appModeNames,
  closest,
  describeValue,
  formatValue,
  keyPath,
  lookup,
  meant,
  modeNames,
  modeName,
  parseValue,
  reqField,
  separatorNames,
  shownValue,
  siteNames,
  siteName,
  strengthInputs,
  strengthNames,
  symbolProblem,
  type ConfigField,
  type FieldKind,
  type Named,
  type NamedKind,
} from '../lib/config/fields';

/** Where a setting lives in a config file: the core's sections and tep's output. */
export type FieldGroup = ConfigGroup | 'output';

/** What a setting holds in the engine's terms, or in tep's output. */
export type FieldTarget = ConfigTarget | { kind: 'output'; key: 'count' | 'sort' };

export type CliField = ConfigField<FieldGroup, FieldTarget>;

/** How many passwords tep g makes when the count is not set: at a terminal, and when its output is piped (presets.json's cli). */
export const countAtTerminal = () => catalog().shared.presets.cli.countAtTerminal;
export const countPiped = () => catalog().shared.presets.cli.countPiped;

/** What the default order puts first, as a phrase: "easiest to type first". */
export const defaultSortHint = () => lowerFirst(sortChoices().find((c) => c.value === defaultSort())!.hint);

/** Every setting tep takes: the core's configuration's, then tep's output. */
export const cliFields = (): readonly CliField[] =>
  derived('cli.fields', (): readonly CliField[] => {
    // The orders, the default first, each with what it puts first: "difficulty (easiest to type first)".
    const orders = [...sortChoices()].sort((a, b) => Number(b.value === defaultSort()) - Number(a.value === defaultSort()));
    const L = limits();
    return [
      ...configFields(),
      // Output.
      { name: 'count', group: 'output', target: { kind: 'output', key: 'count' }, label: fieldLabels().count, description: plain('cli.field.count.description', { min: L.minCount, max: L.maxCount, terminal: countAtTerminal(), piped: countPiped() }), kind: outputKinds().count },
      { name: 'sort', group: 'output', target: { kind: 'output', key: 'sort' }, label: plain('cli.field.sort.label'), description: plain('cli.field.sort.description', { orders: orders.map((c) => plain('cli.field.sort.order', { value: c.value, hint: lowerFirst(c.hint) })) }), kind: outputKinds().sort },
    ];
  });

export const fieldNamed = (name: string) => cliFields().find((f) => f.name === name);
export const fieldsIn = (group: FieldGroup) => cliFields().filter((f) => f.group === group);

/** Short forms of the settings' flags: -n for --count. */
export const SHORT_SETTINGS: Record<string, string> = { count: 'n' };

/** A flag's description, read when shown (cli.flag.<name>), as the catalogue installed then names the modes, the presets and the cap. */
const described = <const N extends string, const S extends string | undefined, const V extends string>(name: N, value: V, short?: S, params?: () => Record<string, string | number>) => ({
  name,
  ...(short === undefined ? {} : { short: short as Exclude<S, undefined> }),
  value,
  get description() {
    return plain(`cli.flag.${name}`, params?.());
  },
});

/** The flags of tep g that are not settings, with what each takes, for help and for messages. */
export const META_FLAGS = [
  described('config', '<file>', 'c'),
  described('no-config', ''),
  described('typing-mode', '<mode>', 'm', () => ({ modes: commas(modeNames().map((m) => m.name)) })),
  described('site', '<preset>', 's', () => ({ presets: commas(siteNames().map((s) => s.name)) })),
  described('rules', '<text>', undefined, () => ({ max: limits().maxRulesTextLength })),
  described('sentence', '-'),
  described('format', '<format>', 'f'),
  described('copy', ''),
  described('explain', ''),
  described('no-color', ''),
  described('quiet', '', 'q'),
  described('help', '', 'h'),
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
    header: [plain('cli.yaml.written', { today }), plain('cli.yaml.use')],
    presetNote: (label) => plain('cli.yaml.presetNote', { mode: label }),
    afterOptions: output.length ? ['', ...output] : [],
  });
}
