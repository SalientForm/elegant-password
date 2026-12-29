---
title: Passwords from a sentence
status: live
summary: One sentence, generated or the user's own, fitted to the site's rules with every option so each password reads as one picture.
sources: ['src/lib/{fromSentence,engine,pipeline,grammar,language,fluff,lengthModel,random,testRandom,text}.*', 'src/lib/generate*', src/components/Sentence.tsx, 'src/catalog/languages/*/{words,language,grammar}.json', src/catalog/shared/presets.json, src/catalog/words.test.ts]
readmes: [src/lib/README.md, src/catalog/README.md]
tests: [src/lib/reduceTo12.test.ts, src/lib/adversarial.test.ts]
---

The idea the product is built on: a password you can remember because it is a sentence.

## Why it exists

People forget random strings, so they reuse an old password or write the new one down. A short, odd sentence sticks in
the mind as a picture, and a password made from it can be rebuilt from memory.

## What the user wants from it

- A password they can recall next month by thinking of the sentence, not by looking it up.
- The choice to use a sentence of their own, one that already means something to them.
- A password that still fits when a site insists on digits, symbols or a short maximum.
- Confidence that a memorable password is not a weak one.

## What using it is like

Press the die and a made-up sentence appears, such as "13 worthy storks openly pet twisty toys". Type over it and it is
yours. Every suggestion is that sentence, squeezed or padded to fit the site: long words shortened, small words turned
into capitals, a digit or a closing mark added where the site demands one. The sentence stays as the hint, so the
password and the way to remember it arrive together.
