---
title: Fun
status: live
summary: Two generated prompts that rebuild the web app and then tep, to copy or download, and how the app was made.
routes: [/fun]
sources: [src/components/FunPage.tsx, src/prompts/*.ts, src/lib/devStats.ts, src/lib/devStats.json]
platformDoc: docs/platform/30-fun.md
---

The header's Fun tab, at `#/fun`, loaded when first visited.

## What it does

Renders two prompts generated from the app's own settings (`src/prompts/specPrompt.ts`, then `cliPrompt.ts` for the
command line on the shared core), each as markdown to copy or download, and the development statistics
(`src/lib/devStats.json`, written by `pnpm stats`).

## Edges

The prompts are built from constants, never from user input.
