#!/usr/bin/env node
/**
 * Drift check for the CLI area's pages (areas.cli of the workspace config, found through the root package.json
 * wayfinder.config). The rules are the kit's (check/cli/check.mjs).
 *
 * Fails when:
 *  - the configured directory does not exist or holds no *.md page
 *  - a page has no front-matter `title:`, numeric `order:` or `summary:`
 *  - two pages resolve to the same slug, or are about the same `command:`
 *  - areas.cli.reviewedAt fails the date rule
 *  - with the hooks file's cliHelp hook: a command has no page, a page's command is gone, an option of a command is not on its
 *    page, or a page shows an option the command's help lacks
 *
 * While areas.cli is a placeholder, the check passes and prints it after its OK line. Placeholders never fail it; --strict fails on each.
 *
 * Usage (from the repository root): node .agents/skills/assess-cli/scripts/check-cli.mjs [--strict]
 */
import { kit } from './kit.mjs';

const { runCheck } = await kit('check/run.mjs');

await runCheck('cli');
