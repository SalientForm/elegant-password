---
title: My list and the typing test
status: live
summary: The Testing column, where chosen suggestions are kept with their hint and readings, and any password can be practised in a typing test that measures how it types.
sources: [src/components/SelectedList.tsx, src/components/TypingTest.tsx, 'src/lib/typingTest.*', 'src/state/selectedStore.*']
readmes: [src/components/README.md, src/state/README.md]
---

Trying a password with your own hands before committing to it, and keeping the ones you choose.

## Why it exists

A password looks fine on screen and then turns out to be awkward the first time it is typed for real, usually at a
login prompt. People also lose track of which suggestion they picked, and of the sentence that makes it memorable.

## What the user wants from it

- To type a candidate a few times and find out how fast and how accurately they manage it.
- To keep the passwords they chose, each with the sentence that brings it back to mind.
- To test a password from somewhere else, not only the product's own.
- For their saved passwords to stay on their own device.

## What using it is like

Type any password, or press "Practise" on a suggestion, and the product times the typing: speed, corrections and
accuracy, set against what it expected. Add a suggestion to My list and it is kept with its hint and its scores, there
again after a reload. Entries can be removed one at a time or all at once.
