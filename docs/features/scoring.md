---
title: Scoring
status: live
summary: How Raw, Strength, the bits, the difficulty score and memorability are worked out, with the full rubric and time-to-guess tables.
routes: [/scoring]
platformDoc: docs/platform/20-scoring.md
sources: [src/components/ScoringPage.tsx, src/components/ModeOptionsTable.tsx, src/components/Difficulty.tsx, 'src/lib/{difficulty,readings,strength,score,modeProfiles,keyboard,choices}.ts']
---

The Scoring page, `#/scoring`, from the page links; it loads when first visited.

## What it does

It explains each figure on a card: Raw, Strength and the session's bits by what the attacker knows, the difficulty
rubric's criteria for each typing mode, memorability, and how long each figure takes to guess. The options each typing
mode fills in are listed in a table with what they measure. Every figure on the page is read from the core, so the
text says what the code does.
