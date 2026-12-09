---
title: Scoring
order: 30
summary: How every figure on a password is worked out, explained in full.
---

> **Not generated yet.** This page was drafted by assess-platform-docs from the product's own text and has not been read by a person.
> **To fill:** Read it against the product, correct what is wrong, then delete these two lines.

The Scoring page explains every figure the app shows on a password, with the full rules behind each. It is reached from the **Scoring** link at the top of every page.

## Strength, Raw and bits

Three ways of saying how hard a password is to guess, by what the attacker knows:

- **Raw**: the attacker knows nothing, and tries every combination of the characters used.
- **Strength**: the attacker knows English and the usual habits, but not this tool.
- **zxcvbn**: a second opinion, from the zxcvbn password-strength library.
- **Bits**: the attacker knows this tool exactly, and the swaps in force.

The page also covers deliberate swaps, why a hint only ever lowers the bits, how to choose a favourite, and a table of how long a password takes to guess.

## Difficulty, 0 to 100

How hard a password is to type, from a set of criteria such as length, reach, row jumps, using the same finger twice and Shift. The criteria are weighted for the Typing mode you chose. **Options by mode** shows what each mode fills in, and **Measured** shows how much easier each mode's choices proved to be.

## Memorability, 0 to 100

How closely the password still looks like its hint, the sentence it came from. Words kept whole count in full, shortened words count for what is kept, and dropped words count for nothing.
