// Help, generated from the field table and the flag list, so it always
// lists exactly the flags tep takes. Its layout (the usage lines, the
// columns, the config file's example) is code; its words are messages
// (cli.help.*), each paragraph or cell one message.

import { CONFIG_VERSION } from '../lib/config/json';
import { commas, joinList, plain } from '../lib/messages';
import { exitMeanings } from './errors';
import { appModeNames, cliFields, fieldsIn, META_FLAGS, modeNames, separatorNames, SHORT_SETTINGS, type CliField, type FieldKind } from './fields';

const pad = (s: string, width: number) => (s.length >= width ? `${s}  ` : s.padEnd(width));

/** What a setting's flag takes, as help writes it: "<8-128>", "<auto|space|none|symbol>". An on/off setting takes nothing. */
export const valueHint = (k: FieldKind) =>
  `<${k.type === 'int' ? `${k.min}-${k.max}` : k.type === 'choice' ? k.choices.map((c) => c.value).join('|') : k.type === 'symbols' ? plain('cli.help.value.symbols') : k.type === 'separator' ? [...separatorNames().map((s) => s.name), plain('cli.help.value.symbol')].join('|') : k.type === 'strength' ? plain('cli.help.value.strength') : plain('cli.help.value.targetLength')}>`;

function fieldFlag(f: CliField): string {
  const short = SHORT_SETTINGS[f.name] ? `-${SHORT_SETTINGS[f.name]}, ` : '    ';
  return f.kind.type === 'bool' ? `${short}--${f.name}, --no-${f.name}` : `${short}--${f.name} ${valueHint(f.kind)}`;
}

/** The commands as the overview lists them: how each is called, and its message. */
const OVERVIEW_COMMANDS = [
  ['tep g [flags]', 'g'],
  ['tep config [file]', 'config'],
  ['tep uninstall', 'uninstall'],
  ['tep help [command]', 'help'],
  ['tep --version', 'version'],
] as const;

/** The overview's examples, each with its comment's message when it has one. */
const overviewExamples = (): readonly (readonly [string, string?])[] => [
  ['tep g', 'default'],
  ['tep g --site short-max-16 --typing-mode two-finger'],
  ['tep g -c bank.yml -n 3'],
  [`tep g --rules "${plain('cli.help.example.rules')}" --format json`],
  ['tep g --sentence - < sentence.txt'],
  ['tep config bank.yml'],
];

/** tep's overview: what it is, its commands, examples and exit codes (tep, tep help, tep -h). */
export function overview(): string {
  const lines = [plain('cli.help.title'), '', plain('cli.help.usageHeading')];
  for (const [call, id] of OVERVIEW_COMMANDS) lines.push(`  ${pad(call, 25)}${plain(`cli.help.command.${id}`)}`);
  lines.push('', plain('cli.help.examplesHeading'));
  for (const [call, id] of overviewExamples()) lines.push(id ? `  ${pad(call, 40)}${plain(`cli.help.example.${id}`)}` : `  ${call}`);
  lines.push('', plain('cli.help.exitCodes', { codes: commas(exitMeanings().map((e) => plain('cli.help.exitCode', { code: e.code, short: e.short }))) }));
  return `${lines.join('\n')}\n`;
}

export function generateHelp(): string {
  const width = Math.max(...cliFields().map((f) => fieldFlag(f).length), ...META_FLAGS.map((m) => m.name.length + m.value.length + 8)) + 2;
  const lines = [plain('cli.help.usage', { call: 'tep g [flags]' }), '', plain('cli.help.g.layers'), ''];
  lines.push(plain('cli.help.g.flags'));
  for (const m of META_FLAGS) {
    const flag = `${'short' in m ? `-${m.short}, ` : '    '}--${m.name}${m.value ? ` ${m.value}` : ''}`;
    lines.push(`  ${pad(flag, width)}${m.description}`);
  }
  for (const group of ['rules', 'options', 'sentence', 'output'] as const) {
    lines.push('', plain(`cli.help.group.${group}`));
    for (const f of fieldsIn(group)) lines.push(`  ${pad(fieldFlag(f), width)}${f.description}`);
  }
  lines.push('', plain('cli.help.g.dash'));
  return `${lines.join('\n')}\n`;
}

/** The config file's example in tep config's help: each line's YAML, then its comment's message when it has one. */
const configExample = (): readonly (readonly [string, string?])[] => [
  [`version: ${CONFIG_VERSION}`],
  ['app-mode: sentences', joinList(appModeNames().map((m) => m.name), 'or')],
  ['typing-mode: two-finger', joinList(modeNames().map((m) => m.name), 'or')],
  ['site: typical-site', plain('cli.help.config.example.site')],
  ['rules:'],
  ['  symbols: "!@#$%"', plain('cli.help.config.example.symbols')],
  ['options: preset', plain('cli.help.config.example.options')],
  ['output:'],
  ['  count: 3'],
];

export function configHelp(): string {
  const example = configExample().map(([yaml, comment]) => `  ${comment ? `${pad(yaml, 26)}# ${comment}` : yaml}`);
  return `${[
    plain('cli.help.usage', { call: 'tep config [file]' }),
    '',
    plain('cli.help.config.review'),
    '',
    plain('cli.help.config.contradictions'),
    '',
    plain('cli.help.config.file'),
    ...example,
    plain('cli.help.config.version1', { version: CONFIG_VERSION }),
  ].join('\n')}\n`;
}

export const uninstallHelp = () => `${plain('cli.help.usage', { call: 'tep uninstall [--yes | -y]' })}\n\n${plain('cli.help.uninstall')}\n`;
