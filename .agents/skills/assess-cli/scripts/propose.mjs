#!/usr/bin/env node
/**
 * The CLI area's first-run proposals (check/cli/propose.mjs): the commands the repository has (each `bin`, and each package script
 * that runs a file which reads its arguments), the pages' directory, and a page to draft for each command of the hooks file's
 * cliHelp that has none. Writes nothing: the skill writes each page.
 *
 * Prints the settings as a table (Setting, Proposed, From) to write into the workspace config and open this skill's
 * REPOSITORY.md with, then what is left to judgement, each with its rule. --json prints it as JSON. The rules are the
 * kit's (check/propose.mjs). Two runs on the same repository print the same.
 *
 * Usage (from the repository root): node .agents/skills/assess-cli/scripts/propose.mjs [--write] [--json]
 */
import { kit } from './kit.mjs';

const { runPropose } = await kit('check/propose.mjs');

await runPropose('cli');
