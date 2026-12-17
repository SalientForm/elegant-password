// The Fun page's second prompt: build tep, the command line, on top of the
// app the first prompt builds. Generated from the CLI's own definitions
// (the field table, the flags, the exit codes, the config writer, the
// messages, the wizard's constraints), so it always describes the tep that
// exists. It names the shared core's functions instead of describing their
// algorithms again: prompt 1 already did, and src/prompts/cliPrompt.test.ts
// checks every name is real.
//
// Only the CLI's pure modules are imported: the Fun page runs in a browser.

import { defaultRequirements } from '../lib/generate';
import { rulesTextLengthProblem } from '../lib/ruleText';
import { defaultSitePreset } from '../lib/sitePresets';
import { capitalise } from '../lib/text';

import { configProblems, drawProblems, warningsOf } from '../lib/consistency';
import { code, say, table, testList } from './markdown';
import { commas, plain } from '../lib/messages';
import { clipboardTools } from '../cli/clipboardTools';
import { CONFIG_VERSION } from '../lib/config/json';
import { fieldShape, loosestValues, noAnswers, QUESTION_BUDGET_MS, type SelectShape } from '../cli/constraints';
import { EXIT, exitMeanings } from '../cli/errors';
import { countAtTerminal, countPiped, defaultSortHint, describeValue, emptyModel, cliFields, fieldNamed, keyPath, modeNames, separatorNames, serializeConfig, siteNames, siteName, strengthInputs, type CliField } from '../cli/fields';
import { configHelp, generateHelp, overview, valueHint } from '../cli/help';
import { contradictionError, drawingWarning, explainWarning, renderExplained } from '../cli/messages';
import { FORMATS, PLAIN, renderError, renderNotice } from '../cli/output';
import { emptyLayer, resolve, rulesTextRefused, type Layer, type Source } from '../cli/resolve';
import { answersOf, formatReview, reviewLines } from '../cli/wizard';
import { limits } from '../lib/catalog';

const block = (s: string, lang = '') => `\`\`\`${lang}\n${s.trimEnd()}\n\`\`\``;

/**
 * The shared core the CLI uses, by module and name. Every one is defined by
 * prompt 1 (it is the app's own src/lib); the CLI calls them and never
 * reimplements them. What each is for is the message
 * prompts.cli.sharedCore.<module> (`config/fields` is `config-fields`).
 * `in` is the module a name is in now when the prompt still names the one it
 * was in: the prompt's text is held byte for byte while the configuration
 * moves into the catalogue (EP-M2.1's golden master), so `mappingSettings`
 * stays named after it folded into the swap manager, `swaps`. For the same
 * reason `data` names the catalogue's value that replaced a name the prompt
 * still gives, by its path in the catalogue: `ALL_SYMBOLS` is
 * `layout.typing.allSymbols`, `slugOf` is gone for the ids the presets and
 * choices carry, and a table the core now builds from the catalogue on use
 * (`DEFAULT_REQUIREMENTS`, `FIELDS`, `MAX_LENGTH`) is named by the data it is
 * built from.
 */
export const SHARED_CORE: readonly { module: string; in?: string; names: string[]; data?: Readonly<Record<string, string>> }[] = [
  { module: 'engine', names: ['runInputs'] },
  { module: 'fitFixes', names: ['fitFixes', 'describeFix'] },
  { module: 'pipeline', names: ['inputsFor', 'presentSuggestions'] },
  { module: 'readings', names: ['scoreReadings'] },
  { module: 'explain', names: ['typingLines', 'twistLine', 'twistOptionsLine', 'easedIn', 'easedLine'] },
  { module: 'consistency', names: ['configProblems', 'drawProblems', 'warningsOf', 'reachableBits'] },
  { module: 'generate', names: ['planProblem', 'shortfallWarning', 'checkRequirements', 'DEFAULT_REQUIREMENTS', 'STRENGTH_PRESETS'], data: { DEFAULT_REQUIREMENTS: 'shared.presets.requirementFields', STRENGTH_PRESETS: 'shared.presets.strengthPresets' } },
  { module: 'validation', names: ['ruleProblems', 'FIELD_LABELS', 'MIN_LENGTH', 'MAX_LENGTH', 'MIN_COUNT', 'MAX_COUNT'], data: { FIELD_LABELS: 'shared.presets.requirementFields', MIN_LENGTH: 'shared.limits.minLength', MAX_LENGTH: 'shared.limits.maxLength', MIN_COUNT: 'shared.limits.minCount', MAX_COUNT: 'shared.limits.maxCount' } },
  { module: 'sitePresets', names: ['SITE_PRESETS', 'DEFAULT_SITE_PRESET', 'RULE_KEYS', 'ALL_SYMBOLS'], data: { SITE_PRESETS: 'shared.presets.sitePresets', DEFAULT_SITE_PRESET: 'shared.presets.sitePresets.0', ALL_SYMBOLS: 'layout.typing.allSymbols' } },
  { module: 'modeProfiles', names: ['profileValues', 'unusedIn', 'PROFILE_KEYS', 'PROFILE_LABELS', 'MINIMAL_BITS', 'modeLabel'], data: { PROFILE_LABELS: 'shared.presets.requirementFields', MINIMAL_BITS: 'shared.presets.strengthPresets.0.bits' } },
  { module: 'ruleText', names: ['parseRuleText', 'mergeParsedRules'] },
  { module: 'config/fields', names: ['APP_MODE_NAMES', 'MODE_NAMES', 'SITE_NAMES', 'lookup', 'closest', 'slugOf', 'FIELDS', 'parseValue', 'formatValue', 'describeValue', 'keyPath', 'OUTPUT_KINDS'], data: { APP_MODE_NAMES: 'shared.presets.choices.appModes', MODE_NAMES: 'shared.presets.typingModes', SITE_NAMES: 'shared.presets.sitePresets', slugOf: 'shared.presets', FIELDS: 'shared.presets.requirementFields', OUTPUT_KINDS: 'shared.presets.choices.sorts' } },
  { module: 'config/json', names: ['emptyModel', 'CONFIG_VERSION', 'MAX_CONFIG_BYTES', 'configToText', 'sectionLines'], data: { MAX_CONFIG_BYTES: 'shared.limits.maxConfigBytes' } },
  { module: 'config/check', names: ['checkConfig'] },
  { module: 'config/yaml', names: ['configFromYaml'] },
  { module: 'mappingSettings', in: 'swaps', names: ['activeMappings', 'mappingSettingsProblems', 'DEFAULT_MAPPING_SETTINGS'] },
  { module: 'choices', names: ['COMFORT_CHOICES', 'SORT_CHOICES', 'SHRINK_CHOICES', 'LENGTH_TAG_CHOICES', 'SEPARATOR_KINDS', 'separatorChoices'], data: { COMFORT_CHOICES: 'shared.presets.choices.comforts', SORT_CHOICES: 'shared.presets.choices.sorts', SHRINK_CHOICES: 'shared.presets.choices.shrinks', LENGTH_TAG_CHOICES: 'shared.presets.choices.lengthTags', SEPARATOR_KINDS: 'shared.presets.choices.separators' } },
  { module: 'fromSentence', names: ['DEFAULT_SENTENCE_OPTIONS', 'SHRINK_FROM_RANGE', 'TARGET_LENGTH_RANGE'], data: { DEFAULT_SENTENCE_OPTIONS: 'shared.presets.defaultSentenceOptions', SHRINK_FROM_RANGE: 'shared.limits.shrinkFrom', TARGET_LENGTH_RANGE: 'shared.limits.targetLength' } },
  { module: 'difficulty', names: ['TYPING_MODES', 'DEFAULT_TYPING_MODE'], data: { TYPING_MODES: 'shared.presets.typingModes', DEFAULT_TYPING_MODE: 'shared.presets.defaultTypingMode' } },
  { module: 'text', names: ['normalizeSentence'] },
];

/** The CLI's files, in the order the prompt lists them; a row's files share a line. What each is for is the message prompts.cli.files.<its first file, without .ts>. */
export const CLI_FILES: readonly (readonly string[])[] = [
  ['bin.ts'],
  ['main.ts'],
  ['errors.ts'],
  ['io.ts'],
  ['fields.ts'],
  ['flags.ts'],
  ['resolve.ts'],
  ['messages.ts'],
  ['output.ts'],
  ['config.ts'],
  ['clipboardTools.ts', 'clipboard.ts'],
  ['generate.ts'],
  ['constraints.ts'],
  ['wizard.ts'],
  ['prompter.ts'],
  ['tepLink.ts'],
  ['uninstall.ts'],
  ['help.ts'],
];

/** The typing modes' names, each with its aliases: "`quick` (or `minimal-quick`)". */
const modeList = () =>
  commas(modeNames().map((m) => (m.aliases.length ? say('cli.generate.flags.modeAliases', { mode: code(m.name), aliases: commas(m.aliases.map(code)) }) : code(m.name))));

/** The shared core, one line a module: its file, its names, what they are for. */
const sharedCoreList = () =>
  SHARED_CORE.map((m) => `  - ${code(`src/lib/${m.module}.ts`)}: ${m.names.map(code).join(', ')}: ${say(`cli.sharedCore.${m.module.replace('/', '-')}`)}.`).join('\n');

/** The CLI's files, one line a row: its files and what they are for. */
const cliFileList = () =>
  CLI_FILES.map((files) => `- ${code(files.map((f) => `src/cli/${f}`).join(', '))}: ${say(`cli.files.${files[0]!.replace(/\.ts$/, '')}`)}.`).join('\n');

function flagRow(f: CliField): string[] {
  const takes = f.kind.type === 'bool' ? `${code(`--${f.name}`)} / ${code(`--no-${f.name}`)}` : code(`--${f.name} ${valueHint(f.kind)}`);
  const target = f.target.kind === 'req' ? `${code(`req.${f.target.key}`)}` : f.target.kind === 'sentence' ? `${code(`sentenceOptions.${f.target.key}`)}` : code(f.target.key);
  return [`${takes}${f.name === 'count' ? ` (${code('-n')})` : ''}`, code(keyPath(f)), target, f.label, f.description];
}

/** tep's refusal of a rules text past the core's cap, as `resolve` throws it. */
const rulesTooLong = () => rulesTextRefused({ kind: 'too-long', source: { kind: 'flag', flag: '--rules' }, text: '', message: rulesTextLengthProblem('x'.repeat(limits().maxRulesTextLength + 1))! });

/** Flags with a source each, as tep g's parser would give them. */
function flagged(values: Record<string, unknown>, extra: { site?: string; mode?: (ReturnType<typeof modeNames>)[number]['value'] } = {}): Layer {
  const layer = emptyLayer();
  const flag = (name: string): Source => ({ kind: 'flag', flag: `--${name}` });
  for (const [name, value] of Object.entries(values)) layer.values[name] = { value, source: flag(name) };
  if (extra.site) layer.site = { value: siteNames().find((s) => s.name === extra.site)!.value, source: flag('site') };
  if (extra.mode) layer.mode = { value: extra.mode, source: flag('typing-mode') };
  return layer;
}

/** A real tep g contradiction, as stderr shows it. */
function contradictionExample(file: Layer | undefined, flags: Layer): string {
  const r = resolve(file, flags, { tty: true });
  return renderError('tep g', contradictionError(configProblems(r.generation.req), r), PLAIN);
}

/** A real tep g warning that no drawn sentence fits, as stderr shows it. */
function drawingExample(flags: Layer): string {
  const r = resolve(undefined, flags, { tty: true });
  return renderNotice('tep g', 'warning', drawingWarning(drawProblems(r.generation.req), r), PLAIN);
}

function examples(): string {
  const fileLayer = emptyLayer();
  fileLayer.values['min-length'] = { value: 20, source: { kind: 'file', file: 'tep.yml', line: 3, key: 'rules.min-length' } };
  const one = contradictionExample(fileLayer, flagged({ 'max-length': 16 }));
  const two = contradictionExample(undefined, flagged({ 'min-length': 40, symbols: '', 'min-symbols': 2 }));
  const plan = drawingExample(flagged({ 'min-length': 4, 'max-length': 6, 'min-uppercase': 0, 'min-digits': 0, 'min-symbols': 0 }));
  const short = resolve(undefined, flagged({ strength: 50 }, { site: 'short-max-16' }), { tty: true });
  const refer = (f: CliField) => short.sources[f.name]!;
  const warning = warningsOf(short.generation.req).map((w) => renderNotice('tep g', 'warning', renderExplained(explainWarning(w, short.generation.req, refer)), PLAIN)).join('');
  return [
    say('cli.generate.examples.fileAndFlag'),
    block(one),
    say('cli.generate.examples.twoProblems'),
    block(two),
    say('cli.generate.examples.planning'),
    block(plan),
    say('cli.generate.examples.unreachable'),
    block(warning),
  ].join('\n\n');
}

function wizardExamples(): string {
  const answers = answersOf({ ...emptyModel(), typingMode: 'two-finger', site: siteName(defaultSitePreset()) });
  const review = formatReview(reviewLines(answers)).join('\n');
  const separator = fieldShape(fieldNamed('separator')!, { ...noAnswers(), typingMode: 'ten-finger', site: 'no-spaces', options: {} }, () => undefined) as SelectShape<unknown>;
  const choices = separator.choices.map((c) => `- ${c.blocked ? say('cli.wizard.examples.blocked', { label: c.label, hint: plain('cli.wizard.notAllowed', { why: c.blocked }) }) : c.label}`).join('\n');
  return [
    say('cli.wizard.examples.review', { site: defaultSitePreset().label }),
    block(review),
    say('cli.wizard.examples.separator'),
    choices,
  ].join('\n\n');
}

export function buildCliPrompt(): string {
  const sample = serializeConfig(
    {
      ...emptyModel(),
      typingMode: 'two-finger',
      site: 'short-max-16',
      rules: { 'max-length': 14 },
      options: { strength: 40, separator: ' ', swaps: 2 },
      output: { count: 3 },
      swaps: { disabled: ['a>@'], custom: [{ from: 'ph', to: 'f' }] },
    },
    '2026-10-20',
  );
  const tools = [
    ['macOS', clipboardTools('darwin', {})],
    ['Wayland', clipboardTools('linux', { WAYLAND_DISPLAY: '1' })],
    ['X11', clipboardTools('linux', { DISPLAY: '1' })],
    ['WSL', clipboardTools('linux', { WSL_DISTRO_NAME: '1' })],
  ] as const;

  return `# ${say('cli.title')}

${say('cli.intro')}

## 1. ${say('cli.principles.heading')}

- ${say('cli.principles.sharedCore')}

${sharedCoreList()}

- ${say('cli.principles.noContradictions')}
- ${say('cli.principles.messages')}
- ${say('cli.principles.stack')}

## 2. ${say('cli.layout.heading')}

${cliFileList()}
- ${say('cli.layout.boundaries')}

## 3. ${say('cli.commands.heading')}

${block(overview())}

${table([say('cli.commands.table.code'), say('cli.commands.table.meaning')], exitMeanings().map((e) => [e.code, e.meaning]))}

${say('cli.commands.errors', { unexpected: EXIT.unexpected, interrupted: EXIT.interrupted })}

${say('cli.commands.uninstall', { usage: EXIT.usage, ok: EXIT.ok })}

## 4. ${say('cli.generate.heading')}

### 4.1 ${say('cli.generate.layers.heading')}

${say('cli.generate.layers.order', { usage: EXIT.usage, maxLength: limits().maxLength, maxRulesTextLength: limits().maxRulesTextLength, tooLongTitle: rulesTooLong().title, tooLongDetail: rulesTooLong().details[0]!, countAtTerminal: countAtTerminal(), countPiped: countPiped(), unusedWarning: resolve(undefined, flagged({ 'avoid-pinky': true }, { mode: 'two-finger' }), { tty: true }).warnings[0]! })}

${say('cli.generate.layers.checks', { contradiction: EXIT.contradiction, unexpected: EXIT.unexpected })}

### 4.2 ${say('cli.generate.flags.heading')}

${block(generateHelp())}

${say('cli.generate.flags.table')}

${table((['flag', 'key', 'field', 'label', 'help'] as const).map((h) => say(`cli.generate.flags.table.${h}`)), cliFields().map(flagRow))}

${say('cli.generate.flags.values', { separators: separatorNames().map((n) => code(n.name)).join(', '), strengths: strengthInputs().map(code), maxTargetBits: limits().maxTargetBits, modes: modeList(), sites: siteNames().map((s) => code(s.name)).join(', '), formats: FORMATS.map(code).join(', ') })}

${say('cli.generate.flags.refusals', { usage: EXIT.usage })}

### 4.3 ${say('cli.generate.output.heading')}

- ${say('cli.generate.output.config')}
- ${say('cli.generate.output.table')}
- ${say('cli.generate.output.plain')}
- ${say('cli.generate.output.json')}
- ${say('cli.generate.output.explain')}
- ${say('cli.generate.output.stderr')}
- ${say('cli.generate.output.copy', { tools: tools.map(([where, t]) => `${where}: ${t.map((x) => code(x.command.join(' '))).join(', ')}`).join('; '), usage: EXIT.usage, unexpected: EXIT.unexpected })}

### 4.4 ${say('cli.generate.examples.heading')}

${examples()}

## 5. ${say('cli.configFile.heading')}

${say('cli.configFile.format', { configVersion: CONFIG_VERSION })}

${block(sample, 'yaml')}

${say('cli.configFile.reading', { config: EXIT.config, maxConfigKb: limits().maxConfigBytes / 1024, contradiction: EXIT.contradiction })}

## 6. ${say('cli.wizard.heading')}

${say('cli.wizard.intro', { usage: EXIT.usage, config: EXIT.config })}

### 6.1 ${say('cli.wizard.questions.heading')}

1. ${say('cli.wizard.questions.typingMode')}
2. ${say('cli.wizard.questions.rules', { defaultSite: defaultSitePreset().label, maxRulesTextLength: limits().maxRulesTextLength })}
3. ${say('cli.wizard.questions.options')}
4. ${say('cli.wizard.questions.output', { countAtTerminal: countAtTerminal(), countPiped: countPiped(), defaultSortHint: defaultSortHint() })}

${say('cli.wizard.questions.then')}

### 6.2 ${say('cli.wizard.constraints.heading')}

${say('cli.wizard.constraints.intro')}

${table([say('cli.wizard.constraints.table.setting'), say('cli.wizard.constraints.table.loosest')], Object.entries(loosestValues()).map(([name, v]) => [capitalise(fieldNamed(name)!.label), describeValue(fieldNamed(name)!, v)]))}

- ${say('cli.wizard.constraints.notAllowed')}
- ${say('cli.wizard.constraints.oneChoice')}
- ${say('cli.wizard.constraints.numbers', { maxLength: limits().maxLength })}
- ${say('cli.wizard.constraints.symbols')}
- ${say('cli.wizard.constraints.strength')}
- ${say('cli.wizard.constraints.bug', { unexpected: EXIT.unexpected })}
- ${say('cli.wizard.constraints.budget', { questionBudgetMs: QUESTION_BUDGET_MS })}

${wizardExamples()}

### 6.3 ${say('cli.wizard.review.heading')}

${say('cli.wizard.review.body')}

${block(configHelp())}

## 7. ${say('cli.tests.heading')}

${say('cli.tests.intro', { usage: EXIT.usage, contradiction: EXIT.contradiction, config: EXIT.config })}

### ${say('cli.tests.byFile.heading')}

${testList((file) => file.startsWith('src/cli/') || file === 'src/boundaries.test.ts')}

## 8. ${say('cli.acceptance.heading')}

- ${say('cli.acceptance.defaults', { countAtTerminal: countAtTerminal(), countPiped: countPiped(), maxLength: defaultRequirements().maxLength, targetBits: defaultRequirements().targetBits })}
- ${say('cli.acceptance.sameAsWeb')}
- ${say('cli.acceptance.noContradictions')}
- ${say('cli.acceptance.bundle')}
`;
}
