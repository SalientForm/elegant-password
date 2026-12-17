// tep's entry: picks the command, runs it, and turns whatever it throws
// into a message on stderr and an exit code.

import pkg from '../../package.json';
import { bundled } from '../catalog/bundled';
import { CatalogError, useCatalog, type Catalog } from '../lib/catalog';
import { commas, plain } from '../lib/messages';
import { configCommand } from './config';
import { CliError, configError, EXIT, ISSUES, usageError } from './errors';
import { closest, meant } from './fields';
import { allFlags } from './flags';
import { generateCommand } from './generate';
import { configHelp, generateHelp, overview, uninstallHelp } from './help';
import { Cancelled, type Io } from './io';
import { COLOR, PLAIN, renderError, useColor } from './output';
import { uninstallCommand } from './uninstall';

export const VERSION: string = pkg.version;

/** The commands: each name they answer to, how errors name them, what they run and their help. */
const COMMANDS: { names: readonly string[]; label: string; run?: (rest: string[], io: Io) => Promise<number>; help: () => string }[] = [
  { names: ['g', 'generate'], label: 'tep g', run: generateCommand, help: generateHelp },
  { names: ['config'], label: 'tep config', run: configCommand, help: () => configHelp() },
  { names: ['uninstall'], label: 'tep uninstall', run: uninstallCommand, help: uninstallHelp },
  { names: ['help'], label: 'tep help', help: overview },
];
const commandNamed = (name: string) => COMMANDS.find((c) => c.names.includes(name));
/** "The commands are g (generate), config, uninstall and help." */
const commandList = () => plain('cli.main.commands', { commands: COMMANDS.map((c) => (c.names.length > 1 ? plain('cli.main.commandAlso', { name: c.names[0]!, also: commas(c.names.slice(1)) }) : c.names[0]!)) });
const VERSION_FLAGS = ['--version', '-V'];

async function dispatch(argv: string[], io: Io): Promise<number> {
  const [command, ...rest] = argv;
  if (command === undefined || command === '-h' || command === '--help') {
    io.stdout.write(overview());
    return EXIT.ok;
  }
  if (VERSION_FLAGS.includes(command)) {
    io.stdout.write(`tep ${VERSION}\n`);
    return EXIT.ok;
  }
  if (command === 'help') {
    const topic = rest[0];
    const c = topic === undefined ? commandNamed('help')! : commandNamed(topic);
    if (!c) throw usageError(plain('cli.main.noCommand', { topic: topic! }), commandList());
    io.stdout.write(c.help());
    return EXIT.ok;
  }
  const c = commandNamed(command);
  if (c?.run) return c.run(rest, io);
  if (command.startsWith('-')) {
    // -v is almost always --version; a real tep g flag is a command left out; anything else is unknown.
    const version = closest(command, VERSION_FLAGS);
    if (version) throw usageError(plain('cli.main.notAFlag', { flag: command, meant: meant(command, VERSION_FLAGS) }), plain('cli.main.versionHow'));
    if (allFlags().includes(command)) throw usageError(plain('cli.main.commandFirst', { example: `tep g ${argv.join(' ')}` }), plain('cli.main.helpHow'));
    throw usageError(plain('cli.main.notAFlag', { flag: command, meant: '' }), plain('cli.main.flagsHow'));
  }
  throw usageError(plain('cli.main.notACommand', { command, meant: meant(command, COMMANDS.flatMap((x) => x.names)) }), commandList());
}

/** How errors name the command: "tep g", "tep config", "tep uninstall", "tep help", or "tep". */
const commandName = (argv: string[]) => commandNamed(argv[0] ?? '')?.label ?? 'tep';

/**
 * A catalogue that failed its check. Its words are the code's, in English,
 * and it is printed without the catalogue's messages: there is no catalogue
 * to read them from (src/catalog/README.md, "What stays English").
 */
class CatalogueFailure extends CliError {}

/**
 * Install the catalogue (src/lib/catalog.ts) before anything reads it. One
 * that fails its check is a configuration that is not valid, exit code 4,
 * with each problem's file and path.
 */
function install(load: () => Catalog): void {
  try {
    useCatalog(load());
  } catch (e) {
    if (!(e instanceof CatalogError)) throw e;
    const { exitCode, title, details } = configError(
      'tep\'s configuration library is not valid, so tep cannot start.',
      ...e.problems.map((p) => `${p.file}${p.path ? ` at ${p.path}` : ''}: ${p.message}`),
      `This is a bug in tep: please report it at ${ISSUES}.`,
    );
    throw new CatalogueFailure(exitCode, title, details);
  }
}

/** An error printed as renderError prints it, but in the code's words alone: for when the catalogue is not to be relied on. */
const renderBare = (name: string, e: CliError, p: typeof PLAIN) => `${p.red(`${name}: error:`)} ${e.title}\n${e.details.map((d) => (d ? `  ${d}\n` : '\n')).join('')}`;

/** Run tep with these arguments, on the catalogue `load` gives (the bundled one unless a test passes another); the exit code. Never throws. */
export async function main(argv: string[], io: Io, load: () => Catalog = bundled): Promise<number> {
  const p = useColor(io.stderr.isTTY, io.env, !argv.includes('--no-color')) ? COLOR : PLAIN;
  const name = commandName(argv);
  try {
    install(load);
    return await dispatch(argv, io);
  } catch (e) {
    if (e instanceof Cancelled) {
      io.stderr.write(`${plain(name === 'tep uninstall' ? 'cli.main.cancelled.uninstall' : name === 'tep g' ? 'cli.main.cancelled.g' : 'cli.main.cancelled.other', { name })}\n`);
      return EXIT.interrupted;
    }
    if (e instanceof CliError) {
      io.stderr.write(e instanceof CatalogueFailure ? renderBare(name, e, p) : renderError(name, e, p));
      return e.exitCode;
    }
    // The last resort, for a bug: in the code's words alone, so it holds even when the bug is in reading a message.
    const message = e instanceof Error ? (e.stack ?? e.message) : String(e);
    io.stderr.write(`${p.red(`${name}: error:`)} something went wrong inside tep: this is a bug.\n  ${message.split('\n').join('\n  ')}\n  Please report it at ${ISSUES} with the command you ran.\n`);
    return EXIT.unexpected;
  }
}
