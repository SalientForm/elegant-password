---
title: Passwords
status: live
summary: The main page, where a site's rules go in and passwords that read as a sentence come out, each with its scores.
routes: [/]
platformDoc: docs/platform/10-passwords.md
sources: [src/main.tsx, src/App.tsx, src/frameGuard.ts, src/styles.css, src/assets/header-bg.webp, 'src/components/{ApplyBar,ErrorBoundary,RequirementsForm,SiteRules,SentenceMode,SessionControls,SlowNotice,StrengthPanel,SuggestionCard,Tabs,TwistsPanel,TypingMode,NumberField,PasswordText,InstantTip,Difficulty,CopyButton}.tsx', 'src/components/{icons,clipboard,columnScroll,scrollbars,resize,useMediaQuery,useShownProblems,useZxcvbn}.ts*', src/state/*.ts*, src/lib/*.ts, src/lib/config/*.ts]
specs: [docs/specs/2026-11-03-core-package-design.md]
---

The first page, `#/` ("Passwords" in the page links): three columns, the options on the left, the suggestions in the
middle and the testing column (the password tester above My list) on the right.

## What it does

The options column takes the site's rules: a site preset, the rules pasted as the sign-up form words them, or each
rule by hand, with the typing mode, the strength target, comfort and style options and the swaps. Edits are a draft
until submitted. Rules that contradict each other are named beside the fields at fault, and nothing is generated
from them. The suggestions are passwords made from a made-up sentence ("Make up a sentence") or from the reader's own
("Use my sentence"), each with its Raw, Strength, bits and zxcvbn badges, its difficulty for the typing mode and its
memorability, ordered by difficulty, memorability or strength. The settings, the current batch and the sentence
survive a reload where the page is on the app's own origin.

## Edges

Generation runs on the page's own thread within the engine's budget; work over 2 s shows the slow notice. The built
app refuses to run in a frame. On a narrow screen the columns shrink to buttons, and on a phone one column is open at
a time.
