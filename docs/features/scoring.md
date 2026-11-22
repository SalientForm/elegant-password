---
title: Scoring
status: live
summary: Explains how Raw, Strength, bits, zxcvbn, difficulty and memorability are worked out, from the core's own figures.
routes: [/scoring]
sources: [src/components/ScoringPage.tsx, 'src/components/{ModeOptionsTable,Difficulty}.tsx', 'src/lib/{generate,twists,commonPasswords,common,difficulty,ease,score,modeProfiles,zxcvbnReading,readings}.ts']
platformDoc: docs/platform/20-scoring.md
---

The Scoring link in the header (`#/scoring`), loaded on first visit.

## What it does

One page of prose and tables on every figure the app shows: the three strength figures by attacker knowledge, the
zxcvbn badge, time to guess, the difficulty rubric, memorability, the options each typing mode turns on, and the
deliberate swaps. Every number, list and label in it is read from `src/lib`, never typed out, so the page says what
the code does.

## Edges

It reads the core and changes nothing; it has no state of its own.
