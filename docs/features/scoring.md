---
title: Scoring
status: live
summary: How Raw, Strength, the bits, Difficulty and Memorability are worked out, with the rubric and time-to-guess tables.
routes: [/scoring]
sources: ['src/components/{Difficulty.tsx,ModeOptionsTable.tsx,ScoringPage.tsx}', 'src/lib/{difficulty.ts,modeProfiles.ts,readings.ts,score.ts,strength.ts,zxcvbnReading.ts}']
platformDoc: docs/platform/20-scoring.md
---

A page of its own (`#/scoring`), linked from the header as "Scoring", loaded when first visited.

## What it does

Explains the three strength figures by what the attacker knows, zxcvbn's second opinion, the difficulty rubric with
the options each typing mode fills in and what was measured, memorability, and time to guess at several attacker
speeds. Its figures come from the core's own constants, so the page always matches the scorer.

## Edges

It explains; it scores nothing the user types.
