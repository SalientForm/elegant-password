---
title: Fun
status: live
summary: Two prompts, generated from the app's own settings, that would rebuild the app and then tep from scratch.
routes: [/fun]
sources: ['src/components/FunPage.tsx', 'src/prompts/{cliPrompt.ts,specPrompt.ts}', 'src/lib/{devStats.json,devStats.ts,testTitles.json}']
platformDoc: docs/platform/30-fun.md
---

A page of its own (`#/fun`), linked from the header as "Fun", loaded when first visited.

## What it does

Renders the web app's rebuild prompt and then the command line's, each generated from the live constants and the
algorithm flow document, with Copy and Download of the markdown, and "How this app was made", figures from the
project's coding transcripts and git history.

## Edges

The prompts read the core and the CLI's tables by name; the files they read are claimed by Passwords and `tep`.
