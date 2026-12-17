// The command lines, parsed with Node's parseArgs, its errors reworded in
// tep's terms so Node's own wording never reaches the user. tep g's: every
// setting in the field table is a flag (--max-length 20, --spaces /
// --no-spaces), plus the flags that are not settings (-c, --typing-mode,
// --site, --format...); each refusal says which flag, what was wrong with
// it, and what it takes. And one parser for the commands that take only a
// few flags (tep config, tep uninstall).

import { parseArgs } from 'node:util';
import { catalog, derived } from '../lib/catalog';
import { defaultSitePreset } from '../lib/sitePresets';
import { punctuated, usageError } from './errors';
import { cliFields, fieldNamed, lookup, meant, META_FLAGS, modeNames, parseValue, SHORT_SETTINGS as SHORT, siteNames, siteName, type Named, type NamedKind } from './fields';
import { FORMATS, type Format } from './output';
import { emptyLayer, type Layer, type Source } from './resolve';

export interface GenerateFlags {
  layer: Layer;
  /** -c: a config file to read instead of ./tep.yml. */
  config?: string;
  noConfig: boolean;
  /** --sentence - was given. */
  sentence: boolean;
  format?: Format;
  copy: boolean;
  explain: boolean;
  color: boolean;
  quiet: boolean;
  help: boolean;
}

type Options = NonNullable<Parameters<typeof parseArgs>[0]>['options'];

/** The flag Node's message names, in its long form where it has one ("-h, --help" names --help). */
function flagNamed(message: string): string | undefined {
  return message.match(/Option '(?:-\w, )?(--?[^' ]+)/)?.[1] ?? message.match(/Unknown option '([^']+)'/)?.[1];
}

function options(): Options {
  const out: Record<string, { type: 'string' | 'boolean'; short?: string }> = {};
  for (const f of cliFields()) {
    const boolean = f.kind.type === 'bool';
    out[f.name] = { type: boolean ? 'boolean' : 'string', ...(SHORT[f.name] ? { short: SHORT[f.name] } : {}) };
    if (boolean) out[`no-${f.name}`] = { type: 'boolean' };
  }
  for (const m of META_FLAGS) {
    out[m.name] = { type: m.value ? 'string' : 'boolean', ...('short' in m ? { short: m.short } : {}) };
  }
  return out;
}

/** Every flag tep g takes, as typed, for "did you mean". */
export const allFlags = (): readonly string[] =>
  derived('cli.allFlags', () => [...cliFields().flatMap((f) => (f.kind.type === 'bool' ? [`--${f.name}`, `--no-${f.name}`] : [`--${f.name}`])), ...META_FLAGS.map((m) => `--${m.name}`)]);

/**
 * An example of a flag with a value, for messages, from presets.json's cli.examples: a count near `int`, a choice's
 * first value, the example of a kind that has one to show whatever the setting, and for a flag that is not a
 * setting the example of what it takes (the default site preset for a preset), else the rules' wording, `text`.
 */
function example(name: string): string {
  const k = fieldNamed(name)?.kind;
  const takes = META_FLAGS.find((m) => m.name === name)?.value;
  const examples = catalog().shared.presets.cli.examples;
  let value: unknown;
  if (k?.type === 'int') value = Math.min(k.max, Math.max(k.min, examples.int));
  else if (k?.type === 'choice') value = k.choices[0]!.value;
  else if (k) value = examples.kinds[k.type];
  else if (takes) value = takes === '<preset>' ? siteName(defaultSitePreset()) : (examples.meta[takes] ?? examples.text);
  return value === undefined ? `--${name}` : `--${name} ${value}`;
}

/** Node's parser errors, in tep's terms. */
function reword(e: unknown, args: string[]): never {
  const err = e as { code?: string; message: string };
  const message = err.message ?? String(e);
  const named = flagNamed(message);
  switch (err.code) {
    case 'ERR_PARSE_ARGS_UNKNOWN_OPTION': {
      const flag = named ?? '?';
      // Config version 2 renamed the typing mode: the old flag names the new one rather than a near miss.
      if (flag === '--mode') throw usageError('--mode is now --typing-mode.', `For example: ${example('typing-mode')}`);
      const positive = flag.slice(5);
      if (flag.startsWith('--no-') && META_FLAGS.some((m) => m.name === positive && !m.value)) {
        throw usageError(`unknown flag ${flag}.`, `${positive} is off unless --${positive} is given; there is no ${flag}.`);
      }
      throw usageError(`unknown flag ${flag}.${meant(flag, allFlags())}`, 'Run "tep help g" for every flag.');
    }
    case 'ERR_PARSE_ARGS_INVALID_OPTION_VALUE': {
      const flag = named ?? '?';
      const name = flag.replace(/^-+/, '');
      const long = name.length === 1 ? (Object.entries(SHORT).find(([, s]) => s === name)?.[0] ?? META_FLAGS.find((m) => 'short' in m && m.short === name)?.name ?? name) : name;
      if (/does not take an argument/.test(message)) {
        const f = fieldNamed(long);
        throw usageError(
          `${flag} takes no value.`,
          f?.kind.type === 'bool' ? `It is on or off: write --${long} for on, --no-${long} for off.` : `Write ${flag} on its own.`,
        );
      }
      if (/ambiguous/.test(message)) {
        // The flag as typed may be the short form ("-n -5"); the message names the long one.
        const meta = META_FLAGS.find((m) => m.name === long);
        const short = SHORT[long] ?? (meta && 'short' in meta ? meta.short : undefined);
        const i = args.findIndex((a) => a === flag || (short !== undefined && a === `-${short}`));
        const value = i >= 0 ? args[i + 1] : undefined;
        // The suggestion uses the long form: "-n=-5" would not parse, "--count=-5" does.
        throw usageError(
          `the value after ${flag === `--${long}` ? flag : `${flag} (--${long})`}${value ? `, "${value}",` : ''} starts with a dash, so it reads as another flag.`,
          value ? `If it is the value, join them with "=": --${long}=${value}` : `Give --${long} a value, as in ${example(long)}.`,
        );
      }
      throw usageError(`${flag} needs a value, as in ${example(long)}.`);
    }
    case 'ERR_PARSE_ARGS_UNEXPECTED_POSITIONAL': {
      const arg = message.match(/Unexpected argument '([^']*)'/)?.[1] ?? '';
      const kv = arg.match(/^([a-z-]+)=(.*)$/);
      throw usageError(
        `"${arg}" is not a flag: tep g takes only flags.`,
        kv ? `Flags start with two dashes: --${kv[1] === 'mode' ? 'typing-mode' : kv[1]} ${kv[2]}` : 'Run "tep help g" for every flag.',
      );
    }
    default:
      throw usageError(`${message}`);
  }
}

/** Parse tep g's arguments. Throws a usage error (exit 2) that names the flag at fault. */
export function parseGenerateArgs(argv: string[]): GenerateFlags {
  let parsed: ReturnType<typeof parseArgs>;
  try {
    parsed = parseArgs({ args: argv, options: options(), strict: true, allowPositionals: false, tokens: true });
  } catch (e) {
    reword(e, argv);
  }
  const values = parsed.values as Record<string, string | boolean | undefined>;

  // A flag given twice, or on and off, is a contradiction on the command line itself. And --no-x is only for a setting
  // that is on or off: Node would take --no-copy quietly, as copy off.
  const seen = new Map<string, string[]>();
  for (const t of parsed.tokens ?? []) {
    if (t.kind !== 'option') continue;
    const setting = t.name.startsWith('no-') ? fieldNamed(t.name.slice(3)) : undefined;
    const name = setting?.kind.type === 'bool' ? setting.name : t.name;
    if (name !== t.name) values[name] = false;
    const forms = seen.get(name) ?? [];
    forms.push(t.value !== undefined ? `${t.rawName} ${t.value}` : t.rawName);
    seen.set(name, forms);
  }
  for (const [name, forms] of seen) {
    if (forms.length < 2) continue;
    const bool = fieldNamed(name)?.kind.type === 'bool';
    const both = bool && new Set(forms.map((f) => f.startsWith('--no-'))).size === 2;
    throw usageError(
      both ? `--${name} and --no-${name} are both given; they contradict each other.` : `--${name} is given ${forms.length} times (${forms.join(', ')}).`,
      both ? `Keep one: --${name} for on, --no-${name} for off.` : 'Give it once, with the value you mean.',
    );
  }
  const noConfig = values['no-config'] === true;
  if (noConfig && values.config !== undefined) {
    throw usageError('-c and --no-config contradict each other: one names a config file, the other says to read none.', 'Keep one.');
  }

  const layer = emptyLayer();
  const flagSource = (name: string): Source => {
    const t = (parsed.tokens ?? []).find((x) => x.kind === 'option' && (x.name === name || x.name === `no-${name}`));
    return { kind: 'flag', flag: t && t.kind === 'option' ? (t.rawName.startsWith('--') ? t.rawName : `${t.rawName} (--${name})`) : `--${name}` };
  };

  for (const f of cliFields()) {
    const raw = values[f.name];
    if (raw === undefined) continue;
    const r = parseValue(f, raw);
    if (!r.ok) throw usageError(punctuated(`--${f.name} ${r.error}`), `For example: ${example(f.name)}`);
    layer.values[f.name] = { value: r.value, source: flagSource(f.name) };
  }

  /** What a flag that takes a name (a typing mode, a site preset) names, when it is given. */
  const named = <T>(flag: string, what: NamedKind, names: readonly Named<T>[]) => {
    const typed = values[flag];
    if (typeof typed !== 'string') return undefined;
    const r = lookup(what, names, typed);
    if (!r.ok) throw usageError(`--${flag} ${r.error}`, `For example: ${example(flag)}`);
    return { value: r.value, source: flagSource(flag) };
  };
  const mode = named('typing-mode', 'typingMode', modeNames());
  if (mode) layer.mode = mode;
  const site = named('site', 'sitePreset', siteNames());
  if (site) layer.site = site;
  if (typeof values.rules === 'string') layer.rulesText = { value: values.rules, source: flagSource('rules') };

  const sentence = values.sentence !== undefined;
  if (sentence && values.sentence !== '-') {
    throw usageError(
      '--sentence takes "-", not the sentence itself.',
      'A sentence typed as an argument is saved in your shell history and can be seen by other users in ps, and it is the secret your password is made from.',
      'Write --sentence - and type the sentence when asked (it is not shown), or pipe it in: tep g --sentence - < sentence.txt',
    );
  }

  let format: Format | undefined;
  if (typeof values.format === 'string') {
    const typed = values.format.toLowerCase();
    if (!FORMATS.includes(typed as Format)) throw usageError(`--format must be one of ${FORMATS.join(', ')}; found "${values.format}".${meant(typed, FORMATS)}`, `For example: ${example('format')}`);
    format = typed as Format;
  }
  if (values.explain && format === 'plain') {
    throw usageError('--explain and --format plain contradict each other: plain output is the passwords alone.', 'Use --format table or --format json with --explain.');
  }

  return {
    layer,
    ...(typeof values.config === 'string' ? { config: values.config } : {}),
    noConfig,
    sentence,
    ...(format ? { format } : {}),
    copy: values.copy === true,
    explain: values.explain === true,
    color: !values['no-color'],
    quiet: values.quiet === true,
    help: values.help === true,
  };
}

/**
 * Parse a command's arguments, or throw a usage error (exit 2) that names
 * the flag at fault and ends with `hint`, how the command is used.
 */
export function parseCommandArgs(args: string[], options: Options, command: string, hint: string, allowPositionals = false) {
  // --no-color is every command's: main reads it, so a command only has to accept it.
  const all = { ...options, 'no-color': { type: 'boolean' } } satisfies Options;
  try {
    const { values, positionals } = parseArgs({ args, options: all, strict: true, allowPositionals });
    return { values: values as Record<string, string | boolean | undefined>, positionals };
  } catch (e) {
    const err = e as { code?: string; message: string };
    const flag = flagNamed(err.message) ?? '?';
    switch (err.code) {
      case 'ERR_PARSE_ARGS_UNKNOWN_OPTION':
        throw usageError(`unknown flag ${flag}.${meant(flag, Object.keys(all).map((name) => `--${name}`))}`, hint);
      case 'ERR_PARSE_ARGS_INVALID_OPTION_VALUE':
        throw usageError(/does not take an argument/.test(err.message) ? `${flag} takes no value.` : `${flag} needs a value.`, hint);
      case 'ERR_PARSE_ARGS_UNEXPECTED_POSITIONAL': {
        const arg = err.message.match(/Unexpected argument '([^']*)'/)?.[1] ?? '';
        throw usageError(`"${arg}" is not a flag: ${command} takes only flags.`, hint);
      }
      default:
        throw usageError(err.message, hint);
    }
  }
}
