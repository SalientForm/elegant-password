#!/usr/bin/env node
/**
 * The Skills area's check: the skills this repository holds of its own. The rules are the kit's (check/agent-skills/check.mjs).
 *
 * Fails when:
 *  - a skill's SKILL.md has no `name:` or `description:`, or its name is not its folder's, unless it is in `.claude/skills` alone: Claude Code does
 *    without them, so there it is a note
 *  - git cannot say which skills are the repository's
 *  - a skill's folder, or a file in one, is a link that leads nowhere
 *  - skills-lock.json names a skill that is not there
 *
 * What it finds in a skill that was installed from elsewhere, or came with a submodule, is a note, and the kit's own skills are the About check's.
 *
 * Usage (from the repository root): node .agents/skills/assess-workspace/scripts/check-skills.mjs
 */
import { kit } from './kit.mjs';

const { runCheck } = await kit('check/run.mjs');

await runCheck('agent-skills');
