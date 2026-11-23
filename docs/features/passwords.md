---
title: Passwords
status: live
summary: The main page, where a site's rules become suggested passwords that read as a sentence, with their scores, a typing test and a shortlist.
routes: [/]
sources: [src/main.tsx, src/App.tsx, src/frameGuard.ts, 'src/components/{ApplyBar,CopyButton,Difficulty,ErrorBoundary,InstantTip,KeyboardMap,ListEntry,ModeOptionsTable,NumberField,PasswordText,RequirementsForm,SelectedList,SentenceMode,SessionControls,SiteRules,SlowNotice,StrengthPanel,SuggestionCard,Tabs,TwistsPanel,TypingMode,TypingTest,clipboard,columnScroll,icons,resize,scrollbars,useMediaQuery,useShownProblems,useZxcvbn}.{ts,tsx}', 'src/state/*.{ts,tsx}', 'src/lib/*.ts', src/styles.css, src/assets/*, index.html, build/csp.ts]
platformDoc: docs/platform/10-passwords.md
roadmap: [EP-M1]
---

The app opens on it (`#/`), and the header's first link, Passwords, returns to it. Its three columns are Options,
Suggestions and Testing; on a phone they are the tabs of the bar at the top.

## What it does

- **Options:** the typing mode, a site preset or the site's pasted rules (what was understood, and what could not be
  kept and why), the requirement options and the swaps. Edits are a draft until submitted from the bar at the foot of
  the page.
- **Suggestions:** the sentence behind the passwords, made up from the word lists or the user's own, and a card per
  password with its hint, its badges (Strength, Raw, Difficulty, Memorability, zxcvbn) and a "Why?" explanation; the
  bits panel below.
- **Testing:** the typing test, My list (the shortlist, each password scored from itself and its hint) and This
  session.

Generation runs in the browser on the shared core (`src/lib/`), with randomness from `crypto.getRandomValues`.

## Edges

Nothing is sent anywhere. On a shared origin (GitHub Pages' `salientform.github.io`) My list and the current batch stay
in memory for the visit (`src/state/origin.ts`). The built app, put in a frame, mounts nothing (`src/frameGuard.ts`).
