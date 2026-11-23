---
title: Scoring
status: live
summary: Explains how Raw, Strength, the bits, zxcvbn's reading, Difficulty and Memorability are worked out.
routes: [/scoring]
sources: [src/components/ScoringPage.tsx, src/components/Difficulty.tsx, src/components/ModeOptionsTable.tsx, src/lib/strength.ts, src/lib/score.ts, src/lib/difficulty.ts, src/lib/readings.ts, src/lib/zxcvbnReading.ts, src/lib/common.ts, src/lib/commonPasswords.ts]
platformDoc: docs/platform/20-scoring.md
---

The header's Scoring tab, at `#/scoring`, loaded when first visited.

## What it does

One page of prose and tables, built from the core's own constants so it always matches the scores: the three strength
figures by attacker knowledge, the zxcvbn badge, the Difficulty rubric and the options each typing mode fills in, and
Memorability's bands.

## Edges

It reads the scores' rules; it scores nothing itself.
