// The command lines, parsed with Node's parseArgs, its errors reworded in
// tep's terms so Node's own wording never reaches the user. tep g's: every
// setting in the field table is a flag (--max-length 20, --spaces /
// --no-spaces), plus the flags that are not settings (-c, --typing-mode,
// --site, --format...); each refusal says which flag, what was wrong with
// it, and what it takes. And one parser for the commands that take only a
// few flags (tep config, tep uninstall).

import { parseArgs } from 'node:util';
import { catalog, derived } from '../lib/catalog';
import { commas, plain } from '../lib/messages';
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

/** "For example: --count 3", the hint under a refused value. */
const forExample = (name: string) => plain('cli.flags.forExample', { example: example(name) });

/** Node's parser errors, in tep's terms. (Node's messages are matched for the flag they name, never shown, but for one it has no code for.) */
function reword(e: unknown, args: string[]): never {
  const err = e as { code?: string; message: string };
  const message = err.message ?? String(e);
  const named = flagNamed(message);
  switch (err.code) {
    case 'ERR_PARSE_ARGS_UNKNOWN_OPTION': {
      const flag = named ?? '?';
      // Config version 2 renamed the typing mode: the old flag names the new one rather than a near miss.
      if (flag === '--mode') throw usageError(plain('cli.flags.modeRenamed'), forExample('typing-mode'));
      const positive = flag.slice(5);
      if (flag.startsWith('--no-') && META_FLAGS.some((m) => m.name === positive && !m.value)) {
        throw usageError(plain('cli.flags.unknown', { flag, meant: '' }), plain('cli.flags.noNegative', { name: positive, flag }));
      }
      throw usageError(plain('cli.flags.unknown', { flag, meant: meant(flag, allFlags()) }), plain('cli.flags.everyFlag'));
    }
    case 'ERR_PARSE_ARGS_INVALID_OPTION_VALUE': {
      const flag = named ?? '?';
      const name = flag.replace(/^-+/, '');
      const long = name.length === 1 ? (Object.entries(SHORT).find(([, s]) => s === name)?.[0] ?? META_FLAGS.find((m) => 'short' in m && m.short === name)?.name ?? name) : name;
      if (/does not take an argument/.test(message)) {
        const f = fieldNamed(long);
        throw usageError(plain('cli.flags.noValue', { flag }), f?.kind.type === 'bool' ? plain('cli.flags.onOff', { name: long }) : plain('cli.flags.alone', { flag }));
      }
      if (/ambiguous/.test(message)) {
        // The flag as typed may be the short form ("-n -5"); the message names the long one.
        const meta = META_FLAGS.find((m) => m.name === long);
        const short = SHORT[long] ?? (meta && 'short' in meta ? meta.short : undefined);
        const i = args.findIndex((a) => a === flag || (short !== undefined && a === `-${short}`));
        const value = i >= 0 ? args[i + 1] : undefined;
        // The suggestion uses the long form: "-n=-5" would not parse, "--count=-5" does.
        const shown = flag === `--${long}` ? flag : plain('cli.flags.shortForm', { flag, long });
        throw usageError(
          value ? plain('cli.flags.dashValue', { flag: shown, value }) : plain('cli.flags.dashNext', { flag: shown }),
          value ? plain('cli.flags.joinValue', { long, value }) : plain('cli.flags.giveValue', { long, example: example(long) }),
        );
      }
      throw usageError(plain('cli.flags.needsValueAsIn', { flag, example: example(long) }));
    }
    case 'ERR_PARSE_ARGS_UNEXPECTED_POSITIONAL': {
      const arg = message.match(/Unexpected argument '([^']*)'/)?.[1] ?? '';
      const kv = arg.match(/^([a-z-]+)=(.*)$/);
      throw usageError(
        plain('cli.flags.notAFlag', { arg, command: 'tep g' }),
        kv ? plain('cli.flags.twoDashes', { flag: `--${kv[1] === 'mode' ? 'typing-mode' : kv[1]} ${kv[2]}` }) : plain('cli.flags.everyFlag'),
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
      both ? plain('cli.flags.onAndOff', { name }) : plain('cli.flags.twice', { name, n: forms.length, forms: commas(forms) }),
      both ? plain('cli.flags.keepOneOf', { name }) : plain('cli.flags.giveOnce'),
    );
  }
  const noConfig = values['no-config'] === true;
  if (noConfig && values.config !== undefined) {
    throw usageError(plain('cli.flags.configAndNoConfig'), plain('cli.flags.keepOne'));
  }

  const layer = emptyLayer();
  const flagSource = (name: string): Source => {
    const t = (parsed.tokens ?? []).find((x) => x.kind === 'option' && (x.name === name || x.name === `no-${name}`));
    return { kind: 'flag', flag: t && t.kind === 'option' ? (t.rawName.startsWith('--') ? t.rawName : plain('cli.flags.shortForm', { flag: t.rawName, long: name })) : `--${name}` };
  };

  for (const f of cliFields()) {
    const raw = values[f.name];
    if (raw === undefined) continue;
    const r = parseValue(f, raw);
    if (!r.ok) throw usageError(punctuated(plain('cli.flags.badValue', { flag: `--${f.name}`, problem: r.error })), forExample(f.name));
    layer.values[f.name] = { value: r.value, source: flagSource(f.name) };
  }

  /** What a flag that takes a name (a typing mode, a site preset) names, when it is given. */
  const named = <T>(flag: string, what: NamedKind, names: readonly Named<T>[]) => {
    const typed = values[flag];
    if (typeof typed !== 'string') return undefined;
    const r = lookup(what, names, typed);
    if (!r.ok) throw usageError(plain('cli.flags.badValue', { flag: `--${flag}`, problem: r.error }), forExample(flag));
    return { value: r.value, source: flagSource(flag) };
  };
  const mode = named('typing-mode', 'typingMode', modeNames());
  if (mode) layer.mode = mode;
  const site = named('site', 'sitePreset', siteNames());
  if (site) layer.site = site;
  if (typeof values.rules === 'string') layer.rulesText = { value: values.rules, source: flagSource('rules') };

  const sentence = values.sentence !== undefined;
  if (sentence && values.sentence !== '-') {
    throw usageError(plain('cli.flags.sentence.title'), plain('cli.flags.sentence.why'), plain('cli.flags.sentence.how'));
  }

  let format: Format | undefined;
  if (typeof values.format === 'string') {
    const typed = values.format.toLowerCase();
    if (!FORMATS.includes(typed as Format)) throw usageError(plain('cli.flags.format', { formats: commas(FORMATS), found: values.format, meant: meant(typed, FORMATS) }), forExample('format'));
    format = typed as Format;
  }
  if (values.explain && format === 'plain') {
    throw usageError(plain('cli.flags.explainPlain'), plain('cli.flags.explainHow'));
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
        throw usageError(plain('cli.flags.unknown', { flag, meant: meant(flag, Object.keys(all).map((name) => `--${name}`)) }), hint);
      case 'ERR_PARSE_ARGS_INVALID_OPTION_VALUE':
        throw usageError(plain(/does not take an argument/.test(err.message) ? 'cli.flags.noValue' : 'cli.flags.needsValue', { flag }), hint);
      case 'ERR_PARSE_ARGS_UNEXPECTED_POSITIONAL': {
        const arg = err.message.match(/Unexpected argument '([^']*)'/)?.[1] ?? '';
        throw usageError(plain('cli.flags.notAFlag', { arg, command }), hint);
      }
      default:
        throw usageError(err.message, hint);
    }
  }
}
