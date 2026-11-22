---
title: Test a password
status: live
summary: Type a password to have its typing timed and scored against the difficulty rubric, with its strength badges.
platformDoc: docs/platform/10-passwords.md#testing
sources: [src/components/TypingTest.tsx, src/components/KeyboardMap.tsx, src/lib/typingTest.ts]
---

The password tester at the top of the Passwords page's right-hand column; a card's or list entry's keyboard button
makes its password the one under test.

## What it does

Every keystroke is timed as the reader types, then Enter scores the run: corrections, time, words per minute and
accuracy against the rubric's estimate, with the Strength and Raw badges and Difficulty. Memorability needs a hint; a
password that arrived without one can be given one. Nothing is stored.

## Edges

A pasted password is kept exactly; more than one line, spaces alone or more than 128 characters are refused with the
reason. On a soft keyboard that names no keys, the typing is read from how the text changes.
