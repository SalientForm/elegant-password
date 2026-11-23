---
title: Scoring
order: 50
summary: What each score on a password means, and what the attacker is assumed to know for each.
---

> **Not generated yet.** This page was drafted by assess-platform-docs from the product's own text and has not been read by a person.
> **To fill:** Read it against the product, correct what is wrong, then delete these two lines.

# Scoring

The **Scoring** page, the second link in the header, explains every figure the app shows on a password.

## Strength, Raw and bits

The three strength figures differ by what the attacker is assumed to know:

- **Raw**: the attacker knows nothing, and tries every combination of the characters used.
- **Strength**: the attacker knows English and the usual habits, but not this tool.
- **Bits**: the attacker knows this tool exactly, and the swaps in force. Bits are this session's figure, shown on the
  cards, and never saved.

Raw and Strength come from the password alone, so a password reads the same on a card, in My list, and a year later.
A hint only ever lowers the bits. **Time to guess** puts the figures in time.

## Difficulty and Memorability

**Difficulty** (0 to 100) says how hard the password is to type, for the mode you chose. **Memorability** (0 to 100)
says how easy it is to remember, from the password and its hint.

## zxcvbn: a second opinion

The fourth badge is what the zxcvbn library says about the password: its crack time for an offline attack, read as very
weak, weak, good or strong. It is worked out in your browser, and is not one of this app's own scores.

## Options by mode and deliberate swaps

The page also lists the options each mode fills in, and the deliberate swaps: words typed with a fixed sound-alike
spelling that is easier on the fingers. **Choosing a favourite** gives advice on picking among the suggestions.
