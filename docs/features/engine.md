---
title: The shared core
status: live
summary: Every algorithm, rule, preset, label and reading, once, in plain TypeScript that both the web app and tep run on.
sources: ['src/lib/**']
roadmap: [EP-M1.1]
---

Reached through both front ends: the web app's pages and `tep`. Neither front end imports past its calls
(`inputsFor`, `runInputs`, `presentSuggestions`, `scoreReadings`), which `src/boundaries.test.ts` holds.

## What it does

Generation as one pure function of plain inputs (sentence templates, word pools, exact counting and sampling under the
length limits, swaps, padding), the checks that find contradictions in a site's rules, the pasted-rules parser, the
typing modes' profiles, and cold scoring of a password from its hint: Strength and Raw from the password alone,
difficulty, memorability and the session's bits.

## Edges

It uses no browser, Node or React API. Its configuration model is moving here from `tep` (`src/lib/config/`), the
first steps of EP-M1.1.
