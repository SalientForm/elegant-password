---
title: Scoring
status: live
summary: How Raw, Strength, the bits, the difficulty score and memorability are worked out, with the full rubric and time-to-guess tables.
routes: [/scoring]
sources: [src/components/ScoringPage.tsx, src/components/ModeOptionsTable.tsx, src/components/Difficulty.tsx, src/components/Tabs.tsx, src/lib/difficulty.ts, src/lib/score.ts, src/lib/strength.ts, src/lib/readings.ts, src/lib/modeProfiles.ts, src/lib/zxcvbnReading.ts, src/lib/keyboard.ts, src/lib/ease.ts, src/lib/generate.ts]
---

The Scoring page, `#/scoring` (Scoring in the header), loaded when first visited.

## What it does

Explains each figure a password carries: Raw, Strength and the bits by what the attacker knows, the difficulty rubric
with every criterion for each typing mode, the options each typing mode fills in and what they measured, memorability,
and time-to-guess tables for the attack scenarios. Its numbers come from the live constants in `src/lib/`, so the page
never drifts from the scorer.

## Edges

It explains; it scores nothing itself.
