// Help, generated from the field table and the flag list, so it always
// lists exactly the flags tep takes.

import { CONFIG_VERSION } from '../lib/config/json';
import { APP_MODE_NAMES, MODE_NAMES } from '../lib/config/names';
import { EXIT_MEANINGS } from './errors';
import { FIELDS, fieldsIn, META_FLAGS, SEPARATOR_NAMES, SHORT_SETTINGS, type CliField, type FieldGroup, type FieldKind } from './fields';

/** "a, b or c"; one name alone, as it is. */
const orList = (names: readonly string[]) => names.join(', ').replace(/, ([^,]*)$/, ' or $1');

const pad = (s: string, width: number) => (s.length >= width ? `${s}  ` : s.padEnd(width));

/** What a setting's flag takes, as help writes it: "<8-128>", "<auto|space|none|symbol>". An on/off setting takes nothing. */
export const valueHint = (k: FieldKind) =>
  `<${k.type === 'int' ? `${k.min}-${k.max}` : k.type === 'choice' ? k.choices.map((c) => c.value).join('|') : k.type === 'symbols' ? 'symbols' : k.type === 'separator' ? [...SEPARATOR_NAMES.map((s) => s.name), 'symbol'].join('|') : k.type === 'strength' ? 'preset|bits' : 'n|none'}>`;

function fieldFlag(f: CliField): string {
  const short = SHORT_SETTINGS[f.name] ? `-${SHORT_SETTINGS[f.name]}, ` : '    ';
  return f.kind.type === 'bool' ? `${short}--${f.name}, --no-${f.name}` : `${short}--${f.name} ${valueHint(f.kind)}`;
}

const GROUP_TITLES: Record<FieldGroup, string> = {
  rules: 'The site\'s rules (config: rules.<name>)',
  options: 'How passwords are made; --typing-mode fills these in (config: options.<name>)',
  sentence: 'Fitting the sentence, drawn or your own (config: sentence.<name>)',
  output: 'Output (config: output.<name>)',
};

export const OVERVIEW = `tep: the elegant passwords generator, on the command line

Usage:
  tep g [flags]            Generate passwords (also: tep generate)
  tep config [file]        Answer a few questions and write a config file (default ./tep.yml)
  tep uninstall            Take tep off your PATH (asks first)
  tep help [command]       Help for a command
  tep --version            The version

Examples:
  tep g                                   with ./tep.yml if there is one, else the defaults
  tep g --site short-max-16 --typing-mode two-finger
  tep g -c bank.yml -n 3
  tep g --rules "8-20 characters, at least one number" --format json
  tep g --sentence - < sentence.txt
  tep config bank.yml

Exit codes: ${EXIT_MEANINGS.map((e) => `${e.code} ${e.short}`).join(', ')}.
`;

export function generateHelp(): string {
  const width = Math.max(...FIELDS.map((f) => fieldFlag(f).length), ...META_FLAGS.map((m) => m.name.length + m.value.length + 8)) + 2;
  const lines = ['Usage: tep g [flags]', '', 'Settings come from the defaults, then the config file (./tep.yml, or -c), then these flags.', ''];
  lines.push('Flags');
  for (const m of META_FLAGS) {
    const flag = `${'short' in m ? `-${m.short}, ` : '    '}--${m.name}${m.value ? ` ${m.value}` : ''}`;
    lines.push(`  ${pad(flag, width)}${m.description}`);
  }
  for (const group of ['rules', 'options', 'sentence', 'output'] as const) {
    lines.push('', GROUP_TITLES[group]);
    for (const f of fieldsIn(group)) lines.push(`  ${pad(fieldFlag(f), width)}${f.description}`);
  }
  lines.push('', 'A value that starts with a dash is joined with "=": --symbols=-_.');
  return `${lines.join('\n')}\n`;
}

export const CONFIG_HELP = `Usage: tep config [file]

Asks the questions that make a config file, then shows every answer with a
line number: pick a line to change it, s to save, q to quit without saving.
Esc goes back to the review from a line; Ctrl+C stops, writing nothing.
Writes ./tep.yml, or the file named. An existing file is loaded first.

Choices that would contradict an earlier answer are shown but cannot be
picked, with the reason. Needs a terminal.

The file, which can also be written by hand (YAML; every key is optional
except version; the keys are tep g's flags without their dashes):
  version: ${CONFIG_VERSION}
  app-mode: sentences       # ${orList(APP_MODE_NAMES.map((m) => m.name))}
  typing-mode: two-finger   # ${orList(MODE_NAMES.map((m) => m.name))}
  site: typical-site        # a site preset, or rules: with min-length, max-length, ...
  rules:
    symbols: "!@#$%"        # symbols are quoted, as YAML gives many a meaning
  options: preset           # the typing mode's own options, or a map: strength, comfort, ...
  output:
    count: 3
A version 1 file, which names the typing mode "mode", still reads; tep
config writes version ${CONFIG_VERSION}.
`;

export const UNINSTALL_HELP = `Usage: tep uninstall [--yes | -y]

Removes the links that put tep on your PATH: each tep in $TEP_BIN_DIR,
~/.local/bin or a directory on the PATH that links to a built tep (as
pnpm link:cli makes). Lists them and asks first; --yes skips the question.
The checkout and its build stay: pnpm link:cli there puts tep back.
`;
