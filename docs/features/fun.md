---
title: Fun
status: live
summary: A full rebuild-the-app prompt and the command line's, generated from the live constants, with Copy and Download.
routes: [/fun]
platformDoc: docs/platform/30-fun.md
sources: [src/components/FunPage.tsx, src/prompts/*.ts, src/lib/devStats.json, src/lib/testTitles.json]
---

The Fun page, `#/fun`, from the page links; it loads when first visited.

## What it does

It renders two prompts as formatted text: one that would rebuild the web app, and one for the command line that
builds on the app's core by name. Both are generated from the app's own constants and embed the algorithm flow
verbatim as a validation section. Each can be copied or downloaded as markdown.
