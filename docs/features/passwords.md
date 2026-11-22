---
title: Passwords
status: live
summary: Suggests sentence passwords that fit a site's rules and are fast to type, with a password tester and My list.
routes: [/]
sources: [src/main.tsx, src/App.tsx, src/frameGuard.ts, src/styles.css, src/assets/**, src/state/**, 'src/components/{ApplyBar,CopyButton,Difficulty,ErrorBoundary,InstantTip,KeyboardMap,ListEntry,ModeOptionsTable,NumberField,PasswordText,RequirementsForm,SelectedList,SentenceMode,SessionControls,SiteRules,SlowNotice,StrengthPanel,SuggestionCard,Tabs,TwistsPanel,TypingMode,TypingTest,icons}.tsx', 'src/components/{clipboard,columnScroll,resize,scrollbars,useMediaQuery,useShownProblems,useZxcvbn}.ts', src/lib/**]
platformDoc: docs/platform/10-passwords.md
---

The page the app opens on (`#/`), the first of the header's three page links; on a phone its three columns become
the Options, Suggestions and Testing tabs.

## What it does

Takes a site's rules from a preset, the rules form or pasted sign-up text, and a typing mode, and suggests passwords
that read as a sentence: made up (*Make up a sentence*) or fitted to the user's own (*Use my sentence*), each with its
explanation, its swaps and its strength, difficulty and memorability badges. *Test a password* scores any password
cold and times the typing; *My list* keeps chosen passwords with their hints. `PasswordsProvider` owns the state, its
persistence (on the app's own origin only, `src/state/origin.ts`) and generation, which runs on the page's thread
within a 2 s budget. The engine is the shared core, `src/lib/`.

## Edges

Rules that cannot all hold are named and nothing is generated until they are fixed. The built app mounts nothing in a
frame (`src/frameGuard.ts`). On a shared origin My list and the current batch live in memory for the visit only.
