---
title: Scoring
order: 20
summary: How each figure on a password is worked out, what it measures and how long a password would take to guess.
---

> **Not generated yet.** This page was drafted by assess-platform-docs from the product's own text and has not been read by a person.
> **To fill:** Read it against the product, correct what is wrong, then delete these two lines.

Scoring explains the figures every password carries, so you can tell what each one means before you choose.

## Strength, Raw and bits

Three figures, by what an attacker knows: **Raw** when they know nothing, **Strength** when they know English and the
usual habits but not this tool, and **bits** when they know this tool exactly. A hint only ever lowers the bits.
**zxcvbn** gives a second opinion from a well-known password checker.

## Difficulty and memorability

**Difficulty**, from 0 to 100, is how hard the password is to type in the chosen mode: ten-finger, two-finger,
one-handed or minimal-quick. The page lists every criterion and the options each mode fills in. **Memorability**, from
0 to 100, is how closely the password still looks like its sentence.

## Time to guess

Tables of how long a password of a given strength would take to guess, for each kind of attack.
