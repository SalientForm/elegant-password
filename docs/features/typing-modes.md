---
title: Typing modes
status: live
summary: Ten-finger, One-handed, Two-finger and Quick say how a password will be typed; each fills in the options that suit it, and Difficulty is scored for it.
sources: ['src/lib/{modeProfiles,keyboard,difficulty}.*', 'src/components/RequirementsForm.ModeChanged.*', 'src/catalog/layouts/**', src/catalog/shared/measures.json]
readmes: [src/lib/README.md, src/catalog/README.md]
---

Passwords that suit the way this person types.

## Why it exists

A password is typed far more often than it is chosen. One that is easy with ten fingers on a desk can be miserable
with two thumbs on a phone or with one hand free, and a password that is a chore to type gets replaced by a weaker
one.

## What the user wants from it

- To say how they will type the password and get suggestions that are comfortable that way.
- A difficulty score that means something for them, not for a touch typist.
- Not to have to understand a dozen options to get there.

## What using it is like

Pick one of four modes: ten-finger, two-finger, one-handed or minimal-quick. The difficulty score on every password
changes at once to match, and the options that suit that way of typing are filled in as a draft to accept or discard.
A card's "Why?" shows the keys on a keyboard, so it is clear which reaches and jumps cost effort.

The options stay theirs to change, even against the mode. The mode stays picked, marked as changed ("Ten-finger
(changed)"), and Difficulty is still scored for it. Each option that differs says what the mode would set it to, with a
button that puts it back, so a small tweak never means losing track of the mode or starting over.
