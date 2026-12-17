// --copy: the first password onto the system clipboard, through the
// platform's own tool, chosen by platform and session (Linux and macOS;
// WSL through Windows' clip.exe). No tool found is an error that names the
// ones tep tried and how to get one, never a silent no-op.

import { spawnSync } from 'node:child_process';
import { accessSync, constants } from 'node:fs';
import { delimiter, join } from 'node:path';
import { commas, plain } from '../lib/messages';
import { clipboardTools } from './clipboardTools';
import { CliError, EXIT } from './errors';

export interface ClipboardRunner {
  /** Whether `command` is on the PATH. */
  exists(command: string, env: Record<string, string | undefined>): boolean;
  /** Run `command` with `input` on stdin; the exit status and anything it said on stderr. */
  run(command: string[], input: string): { status: number | null; stderr: string; error?: Error };
}

export const systemClipboard: ClipboardRunner = {
  exists(command, env) {
    for (const dir of (env.PATH ?? '').split(delimiter)) {
      if (!dir) continue;
      try {
        accessSync(join(dir, command), constants.X_OK);
        return true;
      } catch {
        // Not here.
      }
    }
    return false;
  },
  run(command, input) {
    const r = spawnSync(command[0]!, command.slice(1), { input, encoding: 'utf8', timeout: 5000, stdio: ['pipe', 'ignore', 'pipe'] });
    return { status: r.status, stderr: (r.stderr ?? '').trim(), error: r.error };
  },
};

/** Copy `text` and return the tool used. Throws a CliError when no tool is found or the tool fails. */
export function copyToClipboard(text: string, platform: NodeJS.Platform, env: Record<string, string | undefined>, runner: ClipboardRunner): string {
  const tools = clipboardTools(platform, env);
  const tool = tools.find((t) => runner.exists(t.command[0]!, env));
  if (!tool) {
    const tried = tools.length ? plain('cli.clipboard.tried', { tools: commas(tools.map((t) => plain('cli.clipboard.tool', { command: t.command[0]!, when: t.when }))) }) : plain('cli.clipboard.noDisplay');
    throw new CliError(EXIT.usage, plain('cli.clipboard.none'), [tried, plain(platform === 'darwin' ? 'cli.clipboard.macosHow' : 'cli.clipboard.linuxHow')]);
  }
  const r = runner.run(tool.command, text);
  if (r.error || r.status !== 0) {
    // The system's own words when the tool could not be run.
    const params = { command: tool.command.join(' '), status: String(r.status), stderr: r.stderr };
    throw new CliError(EXIT.unexpected, plain('cli.clipboard.failed', { tool: tool.command[0]! }), [
      r.error ? r.error.message : plain(r.stderr ? 'cli.clipboard.exitedSaying' : 'cli.clipboard.exited', params),
    ]);
  }
  return tool.command[0]!;
}
