---
title: Passwords
status: live
summary: "The generator: a site's rules in, passwords that read as a sentence out, each with its scores, plus My list and the typing test."
routes: [/]
sources: [src/main.tsx, src/App.tsx, src/frameGuard.ts, src/styles.css, src/assets/**, 'src/components/{ApplyBar,CopyButton,Difficulty,ErrorBoundary,InstantTip,KeyboardMap,ListEntry,NumberField,PasswordText,RequirementsForm,SelectedList,SentenceMode,SessionControls,SiteRules,SlowNotice,StrengthPanel,SuggestionCard,Tabs,TwistsPanel,TypingMode,TypingTest}.tsx', 'src/components/{clipboard,columnScroll,icons,resize,scrollbars,useMediaQuery,useShownProblems,useZxcvbn}.ts*', src/state/**, src/lib/**, build/csp.ts]
specs: [docs/specs/2026-11-03-core-package-design.md]
roadmap: [EP-M1.1]
---

The app's main page, `#/` (Passwords in the header): three columns, the rules and swaps on the left, the suggestions in
the middle and the password tester above My list on the right.

## What it does

- **Two sentence modes.** *Make up a sentence* draws one and builds passwords from it with exact bits; *Use my
  sentence* fits the user's own sentence to the rules (`src/lib/generate.ts`, `src/lib/fromSentence.ts`).
- **A site's rules.** Presets, pasted wording read by `src/lib/ruleText.ts`, and every contradiction caught by
  `src/lib/validation.ts` before anything is generated. Edits are a draft until Submit changes.
- **Scores on every card.** Raw, Strength, the session's bits, zxcvbn's reading, Difficulty for the typing mode and
  Memorability (`src/lib/strength.ts`, `src/lib/score.ts`, `src/lib/difficulty.ts`).
- **Typing modes and swaps.** The mode fills in the options that suit it; swaps are switchable and counted exactly.
- **My list and the typing test.** Saved passwords with their hints, on the app's own origin only
  (`src/state/origin.ts`); any password typed is timed against the rubric's estimate.
- **Survives a refresh.** Settings, mode, swaps and the list in localStorage; the current batch and sentence in
  sessionStorage.

## Edges

Generation runs on the page's thread within the engine's budget (`src/lib/budget.ts`). The built page carries a
Content-Security-Policy that allows no network (`build/csp.ts`) and refuses to run in a frame (`src/frameGuard.ts`).
