---
title: Swaps
status: live
summary: Built-in symbol swaps, number swaps and misspellings, each switchable, plus the user's own and swaps that ease awkward words; their strength is counted exactly.
sources: ['src/lib/{swaps,twists,ease}.*', 'src/catalog/languages/*/swaps.json', src/catalog/swapRules.ts, src/components/TwistsPanel.tsx, 'src/state/configStore.mappings.*']
readmes: [src/lib/README.md, src/catalog/README.md]
---

The substitutions that turn letters into the digits and symbols a site demands.

## Why it exists

Sites require digits and symbols, and the usual answer, "1!" on the end, is the first thing an attacker tries. A swap
inside a word (an "e" typed as "3") meets the rule while the word stays readable. But people differ on which swaps
they find natural, and a swap the person dislikes is one they will mistype.

## What the user wants from it

- Digits and symbols that sit inside the words they already remember.
- Control over which swaps are used, including their own.
- Words that are awkward under the fingers made easier, without anything extra to memorise.

## What using it is like

A panel lists the built-in swaps, each with a switch, and takes new ones of the person's own. Swaps that cannot apply
to the current sentence are greyed out. Their choices are remembered for next time. Some awkward words are quietly
respelled the way they sound ("wise" as "wyse") so they are easier to type.
