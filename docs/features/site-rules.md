---
title: The site's rules
status: live
summary: Site presets and pasted sign-up wording set the length and character rules; rules that cannot all hold are caught and explained, never generated from.
sources: ['src/lib/{sitePresets,ruleText,consistency,validation,fitFixes}.*', src/components/SiteRules.tsx, src/components/RequirementsForm.tsx, 'src/catalog/languages/*/rule-text.json', src/catalog/patterns.ts]
readmes: [src/lib/README.md, src/catalog/README.md]
---

Telling the product what the site will accept, in the site's own words.

## Why it exists

Every site has its own rules, and a password that breaks one is rejected at the moment the person least wants to
start again. Working out by hand which rules a password must meet is tedious and easy to get wrong.

## What the user wants from it

- To copy the rules from the sign-up form and have them understood, with no form of their own to fill in.
- A quick choice for the common cases: a typical site, a bank with a short maximum, no symbols.
- To be told plainly when a rule could not be kept, and never to be handed a password the site will refuse.
- Help when the rules cannot all hold at once, not just an error.

## What using it is like

Tap a preset, or paste the sign-up form's wording, and the product says back what it understood: "8-20 characters, a
digit, a symbol". Anything it could not keep is listed separately with the reason. If two rules contradict each
other, the fields at fault turn red, nothing is generated, and it offers the single changes that would fix it.
