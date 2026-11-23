---
title: Passwords
status: live
summary: Suggests passwords that read as a sentence, from a site's rules and a typing mode, with My list and the typing test beside them.
routes: [/]
sources: [src/App.tsx, src/main.tsx, src/frameGuard.ts, src/styles.css, src/assets/*, 'src/components/{ApplyBar,CopyButton,Difficulty,ErrorBoundary,InstantTip,KeyboardMap,ListEntry,ModeOptionsTable,NumberField,PasswordText,RequirementsForm,SelectedList,SentenceMode,SessionControls,SiteRules,SlowNotice,StrengthPanel,SuggestionCard,Tabs,TwistsPanel,TypingMode,TypingTest}.tsx', 'src/components/{clipboard,columnScroll,icons,resize,scrollbars,useMediaQuery,useShownProblems,useZxcvbn}.ts*', src/state/*.ts*, src/lib/*.ts, src/lib/config/*.ts]
platformDoc: docs/platform/10-passwords.md
---

The app's landing page, at `#/` and the header's Passwords tab: the whole generator in three columns (on a phone,
three tabs).

## What it does

The left column holds the options: a site preset, the typing mode, the site's rules (by hand or pasted from the
sign-up form, read by `src/lib/ruleText.ts`) and the swaps. The middle column is the source sentence, made up by the
app or typed by the user, and the suggestions made from it, each with its badges and its "Why?". The right column is
My list, the passwords added with their hints, and the typing test. `PasswordsProvider` owns the state, persists it
through the stores in `src/state/` and runs the core's engine (`src/lib/engine.ts`) on the page's own thread.

## Edges

Edits are a draft until submitted. My list and the current batch are stored only on the app's own origin
(`src/state/origin.ts`); elsewhere they live in memory for the visit. A framed build shows a notice instead of the app
(`src/frameGuard.ts`).
