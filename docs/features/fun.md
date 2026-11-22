---
title: Fun
status: live
summary: A full rebuild-the-app prompt, generated from the live constants, to read, copy or download as markdown.
routes: [/fun]
platformDoc: docs/platform/30-fun.md
sources: [src/components/FunPage.tsx, src/components/CopyButton.tsx, src/components/Tabs.tsx, src/prompts/*.ts]
---

Fun in the header (`#/fun`), loaded the first time it is visited.

## What it does

It renders two prompts as formatted text, the web app's and then the command line's, each a full specification for
rebuilding the tool from scratch, generated from the live constants and embedding the algorithm flow document as a
validation section. Each can be copied or downloaded as markdown.

## Edges

The prompts are built in the page from the same constants the app uses; nothing is fetched.
