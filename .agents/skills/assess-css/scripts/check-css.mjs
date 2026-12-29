#!/usr/bin/env node
/**
 * Format check for the style register (areas.prescriptions.style of the workspace config, found through the root
 * package.json wayfinder.config), against the CSS standard the kit ships. The rules are the kit's
 * (check/prescriptions.mjs, over check/style-register.mjs). A finding is advice: none ever fails this check.
 *
 * Fails when:
 *  - areas.prescriptions is missing, or style is neither { register, reviewedAt } nor a placeholder
 *  - the register does not exist, or a header line, the intro or a finding's field is missing or malformed
 *  - a finding id repeats, or a rule id is not the standard's
 *  - a rule of the standard is in none of Conforms, Not applicable and the findings' Rule, or in more than one
 *  - a Scans folder, a Where path or a Decision path does not exist
 *  - Reviewed: differs from areas.prescriptions.style.reviewedAt, or that date fails the date rule
 *
 * While Style is a placeholder, the check passes and prints it after its OK line. Placeholders never fail it; --strict fails on each.
 *
 * Usage (from the repository root): node .agents/skills/assess-css/scripts/check-css.mjs [--strict]
 */
import { kit } from './kit.mjs';

const { runCheck } = await kit('check/run.mjs');

await runCheck('prescriptions');
