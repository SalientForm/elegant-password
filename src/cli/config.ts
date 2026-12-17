// tep's config file: YAML, version 2, version 1 still read (spec §6). Read by the core
// (src/lib/config/yaml.ts) with tep's output section, every problem
// reported at once, each with its line, the line itself, what was found and
// what is expected, in tep's words; written back with comments, atomically,
// so a file is never left half-written. And tep config [file], which asks
// for one: load the file if there is one, ask the questions (or open on
// the review), and write the answers. Never writes a contradiction, never
// overwrites without asking.

import * as nodeFs from 'node:fs';
import { basename, dirname, join, resolve as resolvePath } from 'node:path';
import { CONFIG_VERSION, versionsRead } from '../lib/config/json';
import { configLayer } from '../lib/config/resolve';
import { configFromYaml, type YamlProblem } from '../lib/config/yaml';
import { plain } from '../lib/messages';
import { CliError, configError, EXIT, usageError } from './errors';
import { fieldsIn, serializeConfig, type ConfigModel } from './fields';
import { parseCommandArgs } from './flags';
import { configHelp } from './help';
import type { Io } from './io';
import type { Layer, Source } from './resolve';
import { answersOf, modelOf, runHint, Wizard, type WizardHooks } from './wizard';
import { limits } from '../lib/catalog';

export const DEFAULT_CONFIG_FILE = 'tep.yml';

export interface LoadedConfig {
  model: ConfigModel;
  /** The line each key path ("rules.max-length", "mode") is on. */
  lines: Record<string, number>;
  /** The file as messages name it. */
  file: string;
}

/** The longest a line of the file is quoted under a problem: several times what a config's own lines are. */
const MAX_QUOTED_LINE = 200;

/** Read and check a config file's text. Throws a config error (exit 4) listing every problem. */
export function parseConfig(text: string, file: string): LoadedConfig {
  const read = configFromYaml(text, { output: fieldsIn('output') });
  if (read.ok) return { model: read.config, lines: read.lines, file };
  for (const p of read.problems) {
    if (p.code === 'empty') throw configError(plain('cli.config.empty', { file }), plain('cli.config.emptyHow', { file, version: CONFIG_VERSION }));
    if (p.code === 'too-big') throw tooBig(file, p.bytes);
  }
  // Every problem, in line order as the core gives them, each with its line quoted. A file of one long line can have
  // a problem at every character of it: the line is quoted cut short, and the details go in as a list, since there
  // can be more of them than a call takes arguments.
  const lines = text.split(/\r?\n/).map((line) => (line.length > MAX_QUOTED_LINE ? `${line.slice(0, MAX_QUOTED_LINE - 3)}...` : line));
  throw new CliError(
    EXIT.config,
    plain('cli.config.invalid', { file, n: read.problems.length }),
    read.problems.flatMap((p) => [plain('cli.config.problemAt', { file, line: p.line, problem: worded(p) }), `    ${String(p.line).padStart(3)} | ${lines[p.line - 1] ?? ''}`]),
  );
}

/** A problem in tep's words: the core words the ones that would name tep for no front end, and gives a code instead. */
function worded(p: YamlProblem): string {
  switch (p.code) {
    case 'newer-version':
      return plain('cli.config.newerVersion', { version: p.version, read: versionsRead(), current: CONFIG_VERSION });
    case 'anchor':
      return plain(p.hint ? 'cli.config.anchorHint' : 'cli.config.anchor', { name: p.name, hint: p.hint ?? '' });
    case 'alias':
      return plain(p.hint ? 'cli.config.aliasHint' : 'cli.config.alias', { name: p.name, hint: p.hint ?? '' });
    default:
      return p.message;
  }
}

/** A file far too big to be a config, by its size in bytes. */
const tooBig = (display: string, bytes: number) =>
  configError(plain('cli.config.tooBig', { file: display, kb: Math.round(bytes / 1024) }), plain('cli.config.tooBigHow'));

/** The layer a config file adds to the flags, with each value's source: the file and line. */
export function layerOf(loaded: LoadedConfig): Layer {
  const { model, lines, file } = loaded;
  const at = (path: string): Source => {
    const key = path === 'typing-mode' && 'mode' in lines ? 'mode' : path;
    return { kind: 'file', file, line: lines[key] ?? 1, key };
  };
  const layer = configLayer(model, at);
  for (const [name, value] of Object.entries(model.output)) layer.values[name] = { value, source: at(`output.${name}`) };
  return layer;
}

/** Read a config file from disk. A missing file named by -c, an unreadable one or a far too large one is a config error that says which. */
export function readConfigFile(path: string, display = path): string {
  try {
    const st = nodeFs.statSync(path);
    if (st.isDirectory()) throw configError(plain('cli.config.directory', { file: display }), plain('cli.config.directoryHow', { path: join(display, DEFAULT_CONFIG_FILE) }));
    if (st.size > limits().maxConfigBytes) throw tooBig(display, st.size);
    return nodeFs.readFileSync(path, 'utf8');
  } catch (e) {
    throw e instanceof CliError ? e : fsError(e, display);
  }
}

function fsError(e: unknown, display: string) {
  const code = (e as NodeJS.ErrnoException).code;
  if (code === 'ENOENT') return configError(plain('cli.config.missing', { file: display }), plain('cli.config.missingHow', { file: display }));
  if (code === 'EACCES' || code === 'EPERM') return configError(plain('cli.config.unreadable', { file: display, why: plain('cli.config.why.permission') }), plain('cli.config.permissionHow', { file: display }));
  // The system's own words for any other failure.
  return configError(plain('cli.config.unreadable', { file: display, why: (e as Error).message }));
}

/** Load and check a config file. */
export const loadConfig = (path: string, display = path): LoadedConfig => parseConfig(readConfigFile(path, display), display);

// ---------------------------------------------------------------- writing (the text itself: serializeConfig, fields.ts)

/** What writing needs of the file system, for a test to stand in for: without the last two, the path is written as given, as a new file. */
export type WriteFs = Pick<typeof nodeFs, 'openSync' | 'writeFileSync' | 'fsyncSync' | 'closeSync' | 'renameSync' | 'unlinkSync'> & Partial<Pick<typeof nodeFs, 'realpathSync' | 'statSync'>>;

/**
 * Write `text` to `path` atomically: to a temporary file beside it, flushed
 * to disk, then renamed over the target, so a crash or Ctrl+C leaves either
 * the old file or the new one, never half of one. A symlink is followed, so
 * the file it points to is what changes; an existing file keeps its mode,
 * a new one is 0644 (a config holds no secret). Messages name `display`,
 * the path as the user wrote it.
 */
export function writeAtomic(path: string, text: string, fs: WriteFs = nodeFs, display = path): void {
  let target = path;
  let mode = 0o644;
  try {
    target = fs.realpathSync?.(path) ?? path;
    const st = fs.statSync?.(target);
    if (st) mode = st.mode & 0o777;
  } catch {
    // Not there yet: a new file at the path given.
  }
  const tmp = join(dirname(target), `.${basename(target)}.${process.pid}.${Date.now().toString(36)}.tmp`);
  let ownsTemp = false;
  let fd: number | undefined;
  try {
    fd = fs.openSync(tmp, 'wx', mode);
    ownsTemp = true;
    fs.writeFileSync(fd, text);
    fs.fsyncSync(fd);
    fs.closeSync(fd);
    fd = undefined;
    fs.renameSync(tmp, target);
  } catch (e) {
    if (fd !== undefined) {
      try {
        fs.closeSync(fd);
      } catch {
        // Already closed.
      }
    }
    try {
      if (ownsTemp) fs.unlinkSync(tmp);
    } catch {
      // Preserve the original write error.
    }
    const code = (e as NodeJS.ErrnoException).code;
    const why = code === 'EACCES' || code === 'EPERM' ? plain('cli.config.why.permission') : code === 'ENOSPC' ? plain('cli.config.why.diskFull') : code === 'ENOENT' ? plain('cli.config.why.noDirectory') : (e as Error).message;
    throw configError(plain('cli.config.notWritten', { file: display, why }), plain('cli.config.nothingChanged'));
  }
}

// ---------------------------------------------------------------- tep config

/** A date as the config's header writes it: 2026-10-20, local time. */
const isoDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export async function configCommand(argv: string[], io: Io, hooks?: WizardHooks): Promise<number> {
  const parsed = parseCommandArgs(argv, { help: { type: 'boolean', short: 'h' } }, 'tep config', plain('cli.config.usage'), true);
  if (parsed.values.help) {
    io.stdout.write(configHelp());
    return EXIT.ok;
  }
  if (parsed.positionals.length > 1) {
    throw usageError(plain('cli.config.oneFile', { n: parsed.positionals.length, files: parsed.positionals.join(' ') }), plain('cli.config.oneFileHow'));
  }
  const file = parsed.positionals[0] ?? DEFAULT_CONFIG_FILE;
  if (!io.stdin.isTTY) {
    throw usageError(plain('cli.config.noTerminal'), plain('cli.config.noTerminalHow', { file }));
  }

  const abs = resolvePath(io.cwd, file);
  if (!nodeFs.existsSync(dirname(abs))) throw configError(plain('cli.config.noDirectory', { file, directory: dirname(file) }), plain('cli.config.noDirectoryHow'));
  const exists = nodeFs.existsSync(abs);
  if (exists && nodeFs.statSync(abs).isDirectory()) throw configError(plain('cli.config.directory', { file }), plain('cli.config.directoryName', { path: `${file.replace(/\/$/, '')}/${DEFAULT_CONFIG_FILE}` }));

  let start;
  if (exists) {
    try {
      start = answersOf(loadConfig(abs, file).model);
    } catch (e) {
      if (e instanceof CliError && e.exitCode === EXIT.config) {
        throw new CliError(EXIT.config, e.title, [...e.details, plain('cli.config.noOverwrite', { file })]);
      }
      throw e;
    }
  }

  const prompter = io.prompter();
  prompter.info(plain(exists ? 'cli.config.editing' : 'cli.config.writing', { file }));
  const confirmSave = exists ? () => prompter.confirm({ message: plain('cli.config.overwrite', { file }), initialValue: true }) : undefined;
  const wizard = new Wizard({ prompter, file, hooks, confirmSave });
  const result = await wizard.run(start);
  if (result.kind === 'quit') {
    prompter.info(plain('cli.config.quit'));
    return EXIT.ok;
  }
  writeAtomic(abs, serializeConfig(modelOf(result.answers), isoDay(io.now())), undefined, file);
  prompter.info(plain('cli.config.saved', { file, run: runHint(file) }));
  return EXIT.ok;
}
