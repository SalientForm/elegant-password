#!/usr/bin/env node
/**
 * Lists the plain signs of a feature told in the wrong voice, in the feature files or in `docs/FEATURES.md`: a missing or
 * old section, a file path, a code name, an exit code. A sign is a place to read, not a verdict, and none is a failure.
 *
 * Usage (from the repository): node .agents/skills/document-repo/scripts/find-voice-signs.mjs
 */
import { findSigns } from './check-process.mjs';

await findSigns();
