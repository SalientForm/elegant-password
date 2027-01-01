#!/usr/bin/env node
/**
 * Lists (a) exported names with no reference under areas.audit.unusedExports.roots, outside tests and what an index
 * file only passes on, and (b) orphan files nothing imports by relative path; types used nowhere, and files of types
 * alone, are listed apart. The rules are the kit's (check/unused-exports.mjs); the roots, entry files and ignored paths
 * are settings.
 *
 * Usage (from the repository root):
 *   node .agents/skills/assess-feature-audit/scripts/find-unused-exports.mjs [pathPrefix] [--exclude=dir,dir]
 *
 * pathPrefix  only report exports/orphans under this prefix (default: everything)
 * --exclude   comma-separated roots treated as already dead — their files do
 *             not count as users of anything (transitive death)
 *
 * Heuristic, regex-based; confirm each hit before acting on it.
 */
import { kit } from './kit.mjs';

const { loadWorkspaceSettings } = await kit('check/index.mjs');
const { printUnusedExports } = await kit('check/unused-exports.mjs');

printUnusedExports(await loadWorkspaceSettings(), process.argv.slice(2));
