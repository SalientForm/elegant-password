#!/usr/bin/env node
/**
 * Lists the skills `docs/SKILLS.md` must name: the repository's own and, where the repository runs Workspace Wayfinder, the
 * kit's, as tables ready to copy. Vendor skills (skills-lock.json) and links that resolve outside the repository are
 * named but not listed.
 *
 * Usage (from the repository): node .agents/skills/document-repo/scripts/list-skills.mjs
 */
import { listSkills } from './check-process.mjs';

await listSkills();
