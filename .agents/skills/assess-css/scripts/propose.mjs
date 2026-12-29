#!/usr/bin/env node
/**
 * The CSS assessment's proposals (check/propose-css.mjs): the register's Stacks, Scans and Prefix, and for each rule of
 * the CSS standard the signals found in the repository's HTML user interface, with the files to read first, and the
 * files of a kind it cannot read. Writes nothing, and never a finding: a signal is a place to look, and the skill
 * decides each rule from what it reads.
 *
 * Prints the settings as a table (Setting, Proposed, From), what is left to judgement, then per rule its read-first
 * files, signals and hints. --json prints it as JSON. The rules are the kit's (check/propose.mjs). Two runs on the
 * same repository print the same.
 *
 * Usage (from the repository root): node .agents/skills/assess-css/scripts/propose.mjs [--json]
 */
import { kit } from './kit.mjs';

const { runPropose } = await kit('check/propose.mjs');

await runPropose('css');
