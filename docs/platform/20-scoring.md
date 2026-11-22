---
title: Scoring
order: 20
summary: How each score on a password is worked out, and what it tells you.
---

> **Not generated yet.** This page was drafted by assess-platform-docs from the product's own text and has not been read by a person.
> **To fill:** Read it against the product, correct what is wrong, then delete these two lines.

# Scoring

The Scoring page, in the header, explains every figure you see on a password, so you can judge a suggestion for
yourself.

## Strength, Raw and bits

Each figure assumes the attacker knows something different:

- **Raw:** the attacker knows nothing, and tries every combination of the characters used.
- **Strength:** the attacker knows English and the usual habits, but not this tool.
- **Bits:** the attacker knows this tool exactly. A hint only ever lowers the bits.
- **zxcvbn:** a second opinion from a widely used library, as an estimate of the time to crack the password.

**Time to guess** turns these figures into how long an attacker would take.

## Difficulty, 0 to 100

How hard the password is to type, from a rubric of criteria such as length, reach, row jumps, keys pressed by the same
finger, Shift and pinky stretches. Each typing mode has its own rubric, and **Options by mode** shows what each mode
changes and what was measured.

## Memorability, 0 to 100

How closely the password still looks like its sentence: whole words keep their full score, shortened words a part of
it, and each random swap costs a little. **Deliberate swaps**, the fixed spellings that make a word easier to type,
cost nothing.

## Choosing a favourite

The page ends with how to weigh the figures against each other when choosing a password to keep.
