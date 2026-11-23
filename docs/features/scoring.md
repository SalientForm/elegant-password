---
title: Scoring
status: live
summary: The page that explains every score the app shows, with its rubrics, bands and the figures they come from.
routes: [/scoring]
sources: [src/components/ScoringPage.tsx, src/components/Difficulty.tsx, src/components/ModeOptionsTable.tsx, src/lib/difficulty.ts, src/lib/generate.ts, src/lib/ease.ts, src/lib/modeProfiles.ts, src/lib/score.ts, src/lib/readings.ts, src/lib/twists.ts, src/lib/zxcvbnReading.ts, src/lib/common.ts, src/lib/commonPasswords.ts]
platformDoc: docs/platform/50-scoring.md
---

The header's Scoring link opens it (`#/scoring`); it loads the first time it is visited.

## What it does

It explains Strength, Raw and bits by what the attacker knows, the time to guess, Difficulty and Memorability (0 to
100, with their rubrics), zxcvbn's second opinion, the options each typing mode fills in, and the deliberate swaps.
Its tables are built from the core's own values, so they match what the app does.

## Edges

It reads the core's constants only: it scores no password of its own.
