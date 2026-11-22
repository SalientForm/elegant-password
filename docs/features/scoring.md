---
title: Scoring
status: live
summary: How Raw, Strength, the bits, the difficulty score and memorability are worked out, with the full rubric and time-to-guess tables.
routes: [/scoring]
platformDoc: docs/platform/20-scoring.md
sources: [src/components/ScoringPage.tsx, src/components/ModeOptionsTable.tsx, src/components/Difficulty.tsx, src/components/Tabs.tsx, src/components/CopyButton.tsx]
---

Scoring in the header (`#/scoring`): a page of explanation, loaded the first time it is visited.

## What it does

It explains each of the scores a password carries, by what the attacker is assumed to know, with the difficulty
rubric for every typing mode, the options each typing mode fills in and what they measured, the memorability rules,
the zxcvbn levels and time-to-guess tables. Its figures are read from the core, so they match what the app computes.

## Edges

It changes nothing: the settings, the sentence and the typing test on the Passwords page stay as they were.
