---
title: Fun
status: live
summary: A full rebuild-the-app prompt, and one for the command line, generated from the live constants, to copy or download as markdown.
routes: [/fun]
sources: [src/components/FunPage.tsx, src/components/CopyButton.tsx, src/prompts/specPrompt.ts, src/prompts/cliPrompt.ts, docs/algorithm-flow.md]
---

The Fun page, `#/fun` (Fun in the header), loaded when first visited.

## What it does

Renders two prompts as formatted text, each with Copy and Download of its markdown: the app's rebuild spec
(`src/prompts/specPrompt.ts`) and then the command line's (`src/prompts/cliPrompt.ts`). Both are generated from the
live constants of the core and the CLI, and the app's embeds the algorithm flow document verbatim as a validation
section.

## Edges

The prompts describe the app as built; they change whenever a constant they quote changes.
