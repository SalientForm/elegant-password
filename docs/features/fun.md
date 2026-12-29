---
title: Fun
status: live
summary: A full rebuild-the-app prompt for the app and then for the command line, generated from the code, to read or download.
routes: [/fun]
sources: [src/components/FunPage.tsx, 'src/prompts/**', 'src/catalog/languages/*/messages/prompts.json', 'src/lib/devStats*', src/lib/testTitles.json]
readmes: [src/components/README.md]
platformDoc: docs/platform/40-fun.md
tests: [src/lib/testTitles.test.ts]
---

A look behind the curtain, for the curious.

## Why it exists

The product was built with AI models, and some visitors want a description complete enough to rebuild it themselves,
or want to know what the building took. Showing the method in the open also backs the product's claim that nothing is
hidden.

## What the user wants from it

- The full prompt that describes the app, ready to copy or download and hand to a model of their own.
- The same for the command line.
- An honest account of which models did the work and what it would have cost.

## What using it is like

Two tabs hold the two prompts, each rendered as readable text with "Copy prompt" and "Download .md". A panel below,
"How this app was made", gives the figures. Nothing here changes any password or setting; it is a page to read.
