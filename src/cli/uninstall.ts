// tep uninstall: removes the links that put tep on the PATH (the ones
// pnpm link:cli makes), after asking. Only a link to a built tep is touched;
// the checkout and its build stay, so pnpm link:cli there puts tep back.

import { rmSync } from 'node:fs';
import { homedir } from 'node:os';
import { delimiter, dirname, join, resolve } from 'node:path';
import { commas, plain } from '../lib/messages';
import { CliError, EXIT, usageError } from './errors';
import { parseCommandArgs } from './flags';
import { uninstallHelp } from './help';
import { wrapHanging, type Io } from './io';
import { isTepLink, linkAt } from './tepLink';

export interface TepLink {
  /** The link: a directory's `tep`. */
  link: string;
  /** Where it points: a checkout's built tep. */
  target: string;
}

/**
 * Each `tep` that is a link to a built tep, in $TEP_BIN_DIR, ~/.local/bin
 * (where pnpm link:cli puts it, on the PATH or not) and every directory on
 * the PATH, in that order, each once. A `tep` that is a file, or a link to
 * anything else, is not tep's to remove.
 */
export function findLinks(env: Record<string, string | undefined>): TepLink[] {
  const dirs = [env.TEP_BIN_DIR, join(env.HOME || homedir(), '.local/bin'), ...(env.PATH ?? '').split(delimiter)].filter((d): d is string => !!d).map((d) => resolve(d));
  const found: TepLink[] = [];
  for (const dir of new Set(dirs)) {
    const link = join(dir, 'tep');
    const to = linkAt(link);
    const target = to ? resolve(dir, to) : '';
    if (isTepLink(target)) found.push({ link, target });
  }
  return found;
}

export async function uninstallCommand(argv: string[], io: Io): Promise<number> {
  const parsed = parseCommandArgs(argv, { yes: { type: 'boolean', short: 'y' }, help: { type: 'boolean', short: 'h' } }, 'tep uninstall', plain('cli.uninstall.usage'));
  if (parsed.values.help) {
    io.stdout.write(uninstallHelp());
    return EXIT.ok;
  }

  const links = findLinks(io.env);
  if (!links.length) {
    io.stdout.write(`${plain('cli.uninstall.none')}\n`);
    return EXIT.ok;
  }

  let say = (line: string) => io.stdout.write(`${line}\n`);
  if (!parsed.values.yes) {
    if (!io.stdin.isTTY) {
      throw usageError(plain('cli.uninstall.noTerminal'), plain('cli.uninstall.noTerminalHow'));
    }
    const prompter = io.prompter();
    const lines = links.flatMap((l) => [l.link, `  -> ${l.target}`]).flatMap((line) => wrapHanging(line, prompter.noteWidth, line.startsWith(' ') ? 5 : 2));
    prompter.note(lines.join('\n'), plain('cli.uninstall.links', { n: links.length }));
    const sure = await prompter.confirm({ message: plain('cli.uninstall.sure'), initialValue: false });
    if (!sure) {
      prompter.info(plain('cli.uninstall.nothingRemoved'));
      return EXIT.ok;
    }
    // A log line has 3 columns before it where a note has 6: wrapped here, so the run-on text stays inside the guide bar.
    say = (line) => prompter.info(wrapHanging(line, prompter.noteWidth + 3, 0).join('\n'));
  }

  for (const { link } of links) {
    try {
      rmSync(link);
    } catch (e) {
      // Node's message names the link again, twice over ("EACCES, Permission denied: /…/tep '/…/tep'"): here it is named once.
      const why = (e as Error).message.replaceAll(link, '').replace(/[\s:,']+$/, '');
      throw new CliError(EXIT.unexpected, plain('cli.uninstall.notRemoved', { link, why }), [plain('cli.uninstall.notRemovedHow')]);
    }
    say(plain('cli.uninstall.removed', { link }));
  }
  const checkouts = [...new Set(links.map((l) => dirname(dirname(l.target))))];
  say(plain('cli.uninstall.checkouts', { n: checkouts.length, checkouts: commas(checkouts) }));
  say(plain('cli.uninstall.hash'));
  return EXIT.ok;
}
