---
title: Scoring
status: live
summary: Every password reads Strength, Raw, Difficulty, Memorability and the zxcvbn library's reading; the Scoring page explains each figure and its rubric.
routes: [/scoring]
sources: [src/components/ScoringPage.tsx, 'src/catalog/languages/*/messages/scoring-page.json', src/components/StrengthPanel.tsx, 'src/state/zxcvbnCheck.*', 'src/lib/{strength,score,readings,explain,common,zxcvbnReading}.*', 'src/catalog/languages/*/common-passwords.json', src/catalog/shared/scoring.json, scripts/commonPasswords.mjs]
readmes: [src/lib/README.md, src/components/README.md]
platformDoc: docs/platform/30-scoring.md
tests: [src/lib/strengthFloor.test.ts]
---

Scores a person can understand and trust, on every password and explained in full on a page of their own.

## Why it exists

"Strong" on a password meter means little when nobody says strong against what. People are left either trusting a
colour or ignoring it. A score is only useful if the person can see what it measures and check it elsewhere.

## What the user wants from it

- To know how hard a password is to guess, how hard it is to type and how easy it is to remember, at a glance.
- The same password to get the same score tomorrow, on a card or in their saved list.
- A second opinion from a tool they may already know.
- To be able to read exactly how each figure is worked out, if they care to.

## What using it is like

Each password carries a row of badges: strength two ways, a second opinion from the zxcvbn library, difficulty and
memorability. "Why?" on a card explains its figures in plain sentences, including how long the password would take to
guess. The Scoring page lays out the whole method, with the tables behind each score. A password that is one of the
most common in the world is simply refused.
