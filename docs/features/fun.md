---
title: Fun
status: live
summary: The page with the two prompts that rebuild the app and its command line, and figures on how the app was made.
routes: [/fun]
sources: [src/components/FunPage.tsx, src/components/CopyButton.tsx, src/components/Tabs.tsx, 'src/prompts/*.ts', src/lib/devStats.ts, src/lib/devStats.json, src/lib/testTitles.json]
platformDoc: docs/platform/60-fun.md
---

The header's Fun link opens it (`#/fun`); it loads the first time it is visited.

## What it does

Two prompts, generated from the app's own settings so they always match it: the first builds Elegant Passwords from
scratch, the second adds `tep`. Each can be copied or downloaded as markdown. Beside them, figures on how the app was
built, from the project's AI coding transcripts and its git history (`pnpm stats` refreshes them).

## Edges

The figures are as of the date the page shows; they change only when `pnpm stats` is run.
