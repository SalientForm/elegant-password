# Features

Reviewed: 2026-12-08

What Elegant Passwords does for the people who use it, one section per feature. `Status` is `shipped`, `partial`, or
the roadmap phase that plans it. The READMEs beside the code give each in full: [`src/lib/`](../src/lib/README.md),
[`src/components/`](../src/components/README.md), [`src/state/`](../src/state/README.md) and
[`src/cli/`](../src/cli/README.md).

## Passwords from a sentence

Generate draws a made-up sentence into one box (number, adjective, noun, adverb, verb, adjective, noun, and longer
forms), or the user types or edits their own; every password is fitted from the sentence in the box with every option
(shrinking, initials, two-letter words, made-up nouns, padding, Compress toward N), so it reads as one picture.

- **Where:** `src/lib/generate.ts`, `src/lib/fromSentence.ts`, `src/lib/engine.ts`, `src/components/SentenceMode.tsx`
- **Status:** shipped

## The site's rules

One tap sets a site preset's rules, or the user pastes the sign-up form's wording and the rules are read from it.
Rules that cannot all hold are caught and explained, never generated from.

- **Where:** `src/lib/sitePresets.ts`, `src/lib/ruleText.ts`, `src/lib/consistency.ts`, `src/components/SiteRules.tsx`,
  `src/components/RequirementsForm.tsx`
- **Status:** shipped

## Typing modes

Ten-finger, One-handed, Two-finger and Quick say how the password will be typed; each fills in the options that suit
it, and Difficulty is scored for it. Words are ranked on a QWERTY model that rewards nearby keys and one-row runs.

- **Where:** `src/lib/modeProfiles.ts`, `src/lib/keyboard.ts`, `src/lib/difficulty.ts`, `src/components/SiteRules.tsx`
- **Status:** shipped

## Swaps

64 built-in symbol swaps, number swaps and misspellings, each switchable, plus the user's own, and deliberate swaps that
ease awkward words. Their strength is counted exactly.

- **Where:** `src/lib/swaps.ts`, `src/lib/twists.ts`, `src/lib/ease.ts`, `src/catalog/languages/en/swaps.json`,
  `src/components/TwistsPanel.tsx`
- **Status:** shipped

## Readings and scoring

Every password reads Strength, Raw, Difficulty and Memorability, plus the zxcvbn library's reading and the session's
exact bits, each explained on the card's "Why?". Strength and Raw come from the password alone, so a password reads
the same on a card, in My list and a year later. The Scoring page explains each figure; the right column tests any
password.

- **Where:** `src/lib/strength.ts`, `src/lib/score.ts`, `src/lib/readings.ts`, `src/lib/explain.ts`,
  `src/lib/zxcvbnReading.ts`, `src/components/ScoringPage.tsx`, `src/components/SuggestionCard.tsx`
- **Status:** shipped

## My list and the typing test

The user adds suggestions to My list, each saved with its hint, readings and configuration, and practises a password
in the typing test, which measures how it types.

- **Where:** `src/components/SelectedList.tsx`, `src/components/TypingTest.tsx`, `src/state/selectedStore.ts`
- **Status:** shipped

## The command line, `tep`

`tep g` makes the same passwords in a terminal through the same core, as a table, the passwords alone or JSON;
`tep config` asks the typing mode, the rules and the options and writes `./tep.yml`.

- **Where:** `src/cli/`
- **Status:** shipped

## The Fun page

A full rebuild-the-app prompt, the app's and then the command line's, generated from the code, to download.

- **Where:** `src/components/FunPage.tsx`, `src/prompts/specPrompt.ts`, `src/prompts/cliPrompt.ts`
- **Status:** shipped

## The core as a package

`@salientform/elegant-passwords`: the core for other products, configured by typing mode, site preset and overrides,
in the same config format as `tep`. Built and packed from a checkout (`pnpm pack:package`); not on npm yet.

- **Where:** `src/lib/index.ts`, `src/lib/config/`, `packages/core/`
- **Status:** shipped (EP-M1.1, 2026-12-08)
