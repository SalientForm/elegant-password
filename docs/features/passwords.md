---
title: Passwords
status: live
summary: Enter a site's rules and get passwords that read as a sentence, with their scores and why; keep them in My list and practise typing them.
routes: [/]
platformDoc: docs/platform/10-passwords.md
sources: [src/main.tsx, src/App.tsx, src/frameGuard.ts, src/styles.css, src/assets/*, src/state/*.ts, src/state/*.tsx, src/components/*.ts, 'src/components/{ApplyBar,CopyButton,Difficulty,ErrorBoundary,InstantTip,KeyboardMap,ListEntry,NumberField,PasswordText,RequirementsForm,SelectedList,SentenceMode,SessionControls,SiteRules,SlowNotice,StrengthPanel,SuggestionCard,Tabs,TwistsPanel,TypingMode,TypingTest,icons}.tsx']
roadmap: [EP-M1.1]
---

The app's main page, Passwords in the header, and the page it opens on: three columns, the rules and swaps on the
left, the suggestions in the middle, and the password tester above My list on the right.

## What it does

- **Two ways to start a password:** *Make up a sentence* draws one; *Use my sentence* takes the user's own and fits it
  to the rules.
- **The site's rules** are set by hand, by a site preset, or by pasting the sign-up form's wording, which the form
  reads and summarises. A typing mode (Ten-finger, Two-finger, One-handed, Minimal-quick) fills in the options that
  suit it.
- **Edits are a draft** until Submit changes (or Ctrl+Enter); Discard reverts them. Rules that contradict each other
  are shown at the fields at fault and are never generated.
- **Each suggestion** carries its Strength, Raw, Difficulty and Memorability badges, the session's bits and a zxcvbn
  reading, with a "Why?" explanation, and can be added to My list or sent to the typing test.
- **My list** keeps chosen passwords with their hints, on the app's own origin only; **This session** says where the
  session is kept and can forget it.
- **Test a password** times each keystroke and reports corrections, speed and accuracy against the rubric's estimate.

## Edges

- On a shared origin (the GitHub Pages address) My list and the current batch stay in memory for the visit.
- The built page allows no network at all; generation runs in the page, bounded by the engine's budget.
- Put in a frame by another site, the built app shows a link to open it in its own tab instead of itself.
