---
title: What's available
order: 10
summary: What Elegant Passwords is, and everything it offers today.
---

> **Not generated yet.** This page was drafted by assess-platform-docs from the product's own text and has not been read by a person.
> **To fill:** Read it against the product, correct what is wrong, then delete these two lines.

Elegant Passwords makes passwords that read like a sentence, sit comfortably under your fingers, and are still hard to guess. You enter a site's rules, and it suggests passwords built from a sentence, each with an explanation of why it is strong, how easy it is to type and how easy it is to remember.

Everything happens in your browser. Nothing you type, and no password it makes, is ever sent anywhere.

## The pages

The app has three pages, linked at the top (on a phone, behind the menu button at the top left):

- **Passwords**, the main page: set the site's rules and your preferences, see the suggestions, and test and keep the ones you like. It has three columns, Options, Suggestions and Testing. See [Passwords](20-passwords.md).
- **Scoring**: how every figure on a password is worked out, in full. See [Scoring](30-scoring.md).
- **Fun**: two prompts that describe the whole app in enough detail to rebuild it, and how the app itself was made. See [Fun](40-fun.md).

## What each password tells you

Every suggestion and every password you keep carries the same readings:

- **Strength** and **Raw**: how hard the password is to guess, worked out from the password alone, so it reads the same wherever you see it.
- **Bits**: how hard it is to guess for someone who knows exactly how this app makes passwords. It is shown for this visit and never saved.
- **A second opinion** from the zxcvbn password-strength library, read as very weak, weak, good or strong.
- **Difficulty**, from 0 to 100: how hard it is to type, for the way you type (the Typing mode).
- **Memorability**, from 0 to 100: how closely the password still looks like the sentence it came from.

## Beyond the app

- **A command line**: tep makes the same passwords in a terminal on Linux and macOS, made and scored exactly as the app would.
- **A library**: the same password engine can be built into another project, so it makes and scores passwords the way the app does.
