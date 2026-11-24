---
title: Scoring
order: 20
summary: How each password's strength, difficulty and memorability are worked out, in full.
---

> **Not generated yet.** This page was drafted by assess-platform-docs from the product's own text and has not been read by a person.
> **To fill:** Read it against the product, correct what is wrong, then delete these two lines.

# Scoring

The Scoring page, linked from the top of every page, explains the figures on each password card, and how far to
trust each one.

## Strength, Raw and bits

Three strength figures, by what an attacker knows:

- **Raw**: the attacker knows nothing, and tries every combination of the characters used.
- **Strength**: the attacker knows English and the usual habits, but not this tool.
- **Bits**: the attacker knows this tool exactly. This figure belongs to the current session and is never saved.

**zxcvbn** gives a second opinion, from a widely used library, as an estimated time to crack. A **Time to guess**
table gives the average time to find a password at each strength target, at several attacker speeds, for an
attacker who knows the tool.

## Difficulty, 0 to 100

How hard the password is to type, from a rubric of criteria such as length, reach, row jumps, same-finger pairs and
Shift. The page lists each criterion, the options each typing mode fills in, and what was measured to choose them.

## Memorability, 0 to 100

How closely the password still looks like its hint: words kept whole score in full, shortened words less, and each
random swap costs a little.
