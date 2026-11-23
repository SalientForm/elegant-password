---
title: Scoring
order: 20
summary: 'How each strength figure, Difficulty and Memorability is worked out.'
---

> **Not generated yet.** This page was drafted by assess-platform-docs from the product's own text and has not been read by a person.
> **To fill:** Read it against the product, correct what is wrong, then delete these two lines.

The Scoring page explains every figure a password carries, in one place.

## Strength, Raw and bits

Every password carries three strength figures, one for each level of attacker knowledge:

- **Raw**: the attacker knows nothing, and tries every combination of the characters used. It is what a simple
  strength meter shows, given for comparison.
- **Strength**: the attacker knows English and the usual habits, but not this tool. A password that is one of the most
  common passwords is never suggested.
- **Bits**: the attacker knows this tool exactly. It is counted for this session only and never saved.

Raw and Strength are worked out from the password alone, so a password reads the same wherever it appears. A fourth
badge, **zxcvbn**, is a second opinion from a widely used password checker.

## Difficulty and Memorability

**Difficulty** (0 to 100) says how hard the password is to type in the mode you chose. **Memorability** (0 to 100)
says how closely the password follows its sentence, so how easy it is to recall from the hint.
