---
title: Fun
status: live
summary: Two generated prompts that describe the whole app and tep, to rebuild them with an AI coding assistant.
routes: [/fun]
sources: [src/components/FunPage.tsx, 'src/components/{CopyButton,Tabs}.tsx', src/prompts/**, src/lib/devStats.ts, src/lib/devStats.json]
platformDoc: docs/platform/30-fun.md
---

The Fun link in the header (`#/fun`), loaded on first visit.

## What it does

Builds two markdown prompts from the app's own constants, the web app's spec (`src/prompts/specPrompt.ts`) and the
command line's (`src/prompts/cliPrompt.ts`), renders each, and offers it to copy or download. "How this app was made"
shows the development statistics in `src/lib/devStats.json`, which `pnpm stats` rewrites.

## Edges

The prompts are generated from the code's own values, never from user input, so they always match the build.
