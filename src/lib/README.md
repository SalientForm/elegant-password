# The shared core

`src/lib/` is the engine behind both front ends: the web app and the `tep` command line make and score every password
through it, so the two never disagree.

- The algorithms are here, once, in plain TypeScript with no browser, Node or React. The data they read is in the
  catalogue ([`src/catalog/`](../catalog/README.md)): the word lists, grammar, swaps, keyboard layout, presets,
  scoring tables, limits, the rules-text vocabulary and every sentence the core says, as JSON a front end loads at
  startup.
- Both front ends reach the engine through the same calls (`inputsFor`, `runInputs`, `presentSuggestions`,
  `scoreReadings`).
- `src/boundaries.test.ts` fails if either front end imports past that line or does a step its own way.

This page says what the engine does. [The algorithm flow](../../docs/algorithm-flow.md) maps each rule to the step
that enforces it, and [the design decisions](../../docs/decisions.md) say why.

## Contents

- [As a library](#as-a-library)
- [The sentence](#the-sentence)
- [Site rules](#site-rules)
- [Typing comfort](#typing-comfort)
- [Typing modes](#typing-modes)
- [Scores](#scores)
- [Files](#files)

## As a library

The core is also the package `@salientform/elegant-passwords`, for other projects to build on. Its one entry,
`index.ts`, is the package's promise; everything else here is internal and may change.

- `generate` and `scorePassword` make and score passwords.
- The choices (typing modes, site and strength presets, fields) and the config functions (`configFromYaml`,
  `configToYaml`, `readRulesText`, `resolveConfig`) use the same config format as `tep`.
- The zxcvbn reading is on an entry of its own (`zxcvbnEntry.ts`), so it loads only for a caller that uses it.
- `packages/core/` builds it (`pnpm build:package`) and packs it (`pnpm pack:package`); `package.test.ts` imports the
  build in Node. [Its README](../../packages/core/README.md) is the API for callers. It is not on npm yet.

## The sentence

- **Memorable.** Every password follows a sentence pattern (number, adjective, noun, adverb, verb, adjective, noun,
  and longer forms): you remember one picture, not a string.
- **One engine for every sentence.** Generated or custom, every sentence is fitted to the rules with the options in
  the "Fitting the sentence" card (shrink, small-word capitals, dropping, compress toward a length, padding). Every
  option works on every sentence: a leading number, two-letter words and made-up nouns on your own sentence too.
  Fitting:
  - lowercases;
  - drops inner vowels from long words;
  - meets required digits with swaps half the time, otherwise with a number in front or at the end;
  - meets required symbols with a few swaps, then closing marks.
- **Shapes.**
  - Capital initials: "brings" -> `B`.
  - Two-letter words, first letter + last consonant: "jupiter" -> `jr`.
  - Glue: `5ls`, `Fpc`.
  - When a sentence is drawn, a shaped slot's pool becomes its distinct initials or letter pairs, so the draw's
    entropy stays exact.
- **Compressing toward a length.** In fitting, words compress toward a target length: drop vowels, trim consonants,
  drop small words, initials, then drop words. "jupiter brings 5 leds for piece" at 12 -> `jr;B;5ls;Fpc`.
  - A symbol between words is optional.
  - Fitting is exact: each compression step is finished into a real password, and the least-compressed one that fits
    and keeps every rule is kept.
  - No step takes the letters the uppercase rule needs, so "ducks" with 5 capitals is `DUCKS`, not a refusal.
  - The compression steps from a state depend on the state alone, so the ladders of one batch share every state they
    have in common (one more word kept whole joins the ladder before it within a few steps).
  - A batch's fitting is bounded by work, counted and never timed (`fitBudget` in `limits.json`: 4,000,000
    units; a compression step costs two per token of its state, a rung walked one, a state finished 64 and three
    per character and 24 per token; about a second on a desktop). An ordinary batch spends a hundredth of it. A
    long sentence under rules no state of it meets (fifty words into 16 characters that must hold a lowercase letter
    its initials leave no room for) reaches it: the attempt in hand then goes straight to the last step of backing
    off, every word whole, and no other attempt is made, so the batch ends with the passwords it has or with that
    attempt's problem. Before, that batch took a minute.
  - Property tests prove any sentence reduces to 12 characters that pass every rule (`src/lib/reduceTo12.test.ts`).
- **Made-up nouns.** One or two key rolls joined (`ertdfg`), all lowercase or ALL CAPS, about 14 bits each, counted
  exactly. Only the tool puts one in: a word you type is yours, even one spelled like a key roll ("were").
- **Padding.** A sentence under the site's minimum, even with every word kept whole, is padded, planned once with no
  retry:
  - a word, when more than 3 short;
  - a swapped digit or symbol repeated (`$t33l` -> `$t33333l`);
  - a run of digits;
  - closing marks;
  - a length tag, last: `%50` says the whole password is 50 characters (so 47 characters get `%50`, never 53); `@3`
    says 3 divides the length before it.

  Both tags are switchable. When the site allows none of the tag's symbols, padding goes untagged and the form says so.

## Site rules

- **Site presets.** One tap sets the site's rules, and only those (length, required classes, allowed symbols, spaces).
  Strength, comfort, style and swaps stay yours.

  | Preset | Rules |
  | --- | --- |
  | *Typical site* | the defaults |
  | *No spaces* | no spaces |
  | *No symbols* | letters and digits |
  | *Short max (16)* | 8-16, `!@#$%&*`, as many banks |
  | *8-20, few symbols* | 8-20, `!@#$%^&*` |
  | *NIST passphrase* | 15-64, anything goes, nothing required |

  - The preset the rules match exactly shows pressed.
  - A preset that rules out a separator you chose sets it to Auto and says so beside the presets.
- **Paste the site's rules.** Paste the sign-up form's wording ("Must be 8-20 characters and include at least one
  number and one of !@#$%") and the form fills in, saying what it understood: "8-20 characters, a digit, a symbol from
  !@#$%".
  - The parser (`src/lib/ruleText.ts`) is plain patterns, no network and no model: lengths, "at least N" counts, symbol
    lists, spaces, "letters and numbers only". Its vocabulary is the catalogue's `languages/en/rule-text.json`.
  - Whatever the text does not mention stays as it was; text with no rules says so and changes nothing.
  - Anything the new rules would contradict is fixed in what the text did not say, and named ("maximum raised to 40 to
    fit", "separator set to Auto").
  - Presets and pasted rules are drafts like any edit.
- **"3 of the following 4" is kept as three.** A choice of kinds ("at least 3 of: uppercase, lowercase, numbers,
  symbols", "a number or a symbol") is kept by requiring that many of the kinds listed:
  - the cheapest to type first: letters (which every password has), then a lowercase letter, an uppercase letter, a
    digit, a symbol;
  - never a kind the text rules out;
  - the line says what was asked and what was kept: "at least 3 of uppercase, lowercase, digits and symbols (kept as
    an uppercase letter, a lowercase letter and a digit)". It never claims all four.
  - A choice it cannot keep (it recognises fewer kinds than asked) is listed under "Not kept".
- **The box takes up to 2,000 characters** (`maxRulesTextLength` in `limits.json`, the CLI's cap too), several times a sign-up
  form's rules with their labels. A paste that would pass it is refused whole, with the reason, never cut, so no rule
  past a cut is dropped unseen. The text is read once per change.
- **Rules that cannot all hold are caught, never generated.** One pure function (`src/lib/validation.ts`) finds every
  contradiction:
  - a minimum above the maximum;
  - more required uppercase letters, digits and symbols than the maximum allows;
  - a symbol required with none allowed (an empty symbols field);
  - a chosen separator or Space the rules forbid;
  - anything out of range.

  Each shows in red beside the fields at fault. While there is any, Submit changes is disabled with the reason above
  it ("Show" goes to the field), Enter and Refresh do nothing, and the last passwords stay.
  - What only planning can know (no drawn sentence is 4-8 characters) is no contradiction: the nearest sentence is
    drawn and fitted, with a warning.
  - Saved settings that contradict themselves load repaired, as few fields reset as will do, with a note naming them.
  - The full table is in the algorithm flow, section 1a.
- **"At least N" rules** for uppercase, digits and symbols (all on by default). Several capitals means whole words in
  capitals, so the case never flips back and forth.
- **Defaults:** max 32 characters, 40-bit target, 2 minimum swaps, deliberate swaps on, and uppercase, digit and
  symbol all required.
- **Rules it cannot keep are named.** Pasted site rules show what was understood and, separately, what was not kept
  and why (a minimum length above 128, "no digits", "at most 2 symbols", "3 of" a list it cannot read); nothing is
  quietly weakened. A minimum number of lowercase letters is a rule like the other counts.

## Typing comfort

- **Fast to type.** Words are ranked on a QWERTY model:
  - it rewards nearby keys and runs along one row;
  - it penalises long reaches, row jumps, same-finger pairs and Shift;
  - case never alternates inside a word: one capital starts a word, several mean whole words in capitals.
- **A comfortable separator, drawn.** Auto by default: one symbol drawn at random for each password, the same in
  every gap, from the allowed symbols that are comfortable to type (no pinky stretch, no far Shift while those rules
  are on) and that Strength does not read as a vowel (never `@ ! |`). With none, a space (thumb), else none. The draw
  adds log2 of the choices to the bits, once per password: 10 symbols and 3.3 bits at the defaults.

  Space, None or any allowed symbol can be chosen instead, and draw nothing.
- **Rolls.** Neighbouring keys on one row under one hand (`asdf`, `ert`, `fg`) are the cheapest move and have their
  own rubric criterion. Numbers favour close-together digits (`357` over `129`).
- **Swaps (twists).** 64 built-in symbol swaps, number swaps and misspellings (`a>@`, `e>3`, `ph>f`, ...), each
  switchable, plus your own.
  - Every kind of swap is a swap set of the catalogue (`languages/en/swaps.json`), managed by `swaps.ts`: the built-in
    sets, the user's own and the deliberate swaps for typing ease. Nothing else reads the sets.
  - Mapping choices are saved in localStorage.
  - Twist strength is counted exactly from the number of distinct ways the twists could land.
  - One word's swapped spellings are written out only within a fixed budget (`spellingBudget` in `limits.json`:
    spellings × the word's letters, 524,288 characters). A word past it takes fewer swaps: three on any word up to
    some 20 letters, two to some 40, one beyond. The draw and the count leave out the same placements, so the count
    stays exact for what can be drawn and is never above what no limit would give, and any password of 128
    characters or sentence of 512 is scored and fitted in bounded time and memory.
  - A swap whose letters are in no word of the sentence in the box, generated or your own, is greyed out, as it cannot
    apply.
- **Deliberate swaps for typing ease** (on by default). Instead of being filtered out, a word with a same-finger jump
  (`e-d`) or a long reach (six key widths or more, `w-i`) is typed with one fixed sound-alike misspelling that removes
  it: `wise` -> `wyse`, `cool` -> `cul`, `bricks` -> `brix`.
  - It is a function of the word alone, so it adds no bits and nothing to remember: the cold scorer works it out from
    the hint, never counts it as a random swap, and charges it no memory load and no memorability.
  - Typing comfort then ranks words as typed. The rule is in `src/lib/ease.ts`, its misspellings the catalogue's
    `ease` swap set.
  - Measured on 6,000 suggestions at the defaults: about 30% get a swap, and those are 1.7 difficulty points easier.
    Over all suggestions, mean difficulty goes 41.6 -> 41.3 and same-finger pairs per 10 keys 0.67 -> 0.61, with
    memorability (73.6) and bits unchanged.
  - A small gain at no cost, so it is on by default; the comfort filter is unchanged. "Ease awkward words with
    deliberate swaps" switches it off.
- **Avoid pinky stretches** (on by default). The tool never picks a symbol more than one key from where a pinky rests
  (`` ` ~ ! ) - _ + = ] } \ | ``). A separator you choose yourself, like `-`, is still used.
- **Keep Shift within reach** (off by default; the One-handed mode turns it on).
  - No shifted symbol more than 4 keys from both Shift keys (`$ % ^ & * (`) is picked.
  - The opening capital goes on a word whose first letter one hand can capitalise while holding Shift (not T G B Y H
    N U J I).
- **Shortest that meets the target** (off by default; Minimal-quick turns it on). Each sentence shape is cut to the
  fewest characters at which it still reaches the target, so the password is as short as the target allows. With the
  **Minimal** strength preset (4 bits) that is the shortest sentence the site's rules allow: 13 characters at the
  defaults.

## Typing modes

- **Mode** (top of the Presets card, first in the left column): how the password will be typed, which every
  difficulty score is for.

  | Mode | Rubric | Options it fills in |
  | --- | --- | --- |
  | Ten-finger | the standard rubric | the defaults |
  | Two-finger | weighs length, travel and symbols; drops rolls and same-finger moves | a space separator, one two-letter word and glue; no use for the pinky rule or deliberate swaps (disabled, with the reason) |
  | One-handed | charges every Shift, most of all a capital or symbol more than 4 keys from both Shift keys | strict comfort, Keep Shift within reach, a space, a two-letter word and glue |
  | Minimal-quick | weighs rolls and staying on one row ("dadsad", "you;poop") | the Minimal target with Shortest that meets the target, strict comfort and a space: the shortest password the site's rules allow |

  - Picking a mode previews its difficulty on the cards, My list and the typing test at once.
  - It fills in the options that suit it (strength, comfort and style; never the site's rules) as a draft, like a site
    preset: Submit applies both and draws a new sentence, Discard reverts both.
  - No mode uses made-up nouns: they are only ever used when you choose them.
  - Each value was kept only if it measured easier in the mode's own rubric than the defaults; the table and the
    figures are on the Scoring page (`pnpm measure:modes` reruns the measurement).

## Scores

- **Strong.** Entropy is computed exactly: log2 of the number of passwords the chosen pattern can produce within the
  length limits, assuming the attacker knows this tool. Words come from `crypto.getRandomValues`, and generation runs
  entirely in the browser.
- **Three strength figures, by what the attacker knows:**
  - **Raw**: nothing (brute force over the characters used);
  - **Strength**: English and the usual habits, not this tool;
  - **bits**: this tool exactly, and the swaps in force.
- **Scores that stay put.** Raw and Strength are worked out from the password alone (`src/lib/strength.ts`), so a
  password reads the same on a card, in your saved list, and a year later.
  - Bits is this session's figure, counted from the password and its hint (`src/lib/score.ts`), shown beside the
    badges and in the bits panel, and never saved.
  - Difficulty and memorability come from the password and its hint, nothing else.
  - Strength's tip reads high, fair or low by its colour.
  - The presets, Everyday to Master password, are targets for the bits; a card below the target says so on its bits
    figure.
- **Repeats add nothing.** A repeated character never raises a figure, and neither does a block typed again
  ("Password1!" three times) or a walk along the keyboard ("asdf").
- **Strength knows English words have a vowel.** A run of letters with none, such as a key roll (`bvsd`) or a
  two-letter word (`ht`), reads as consonants, not as English, unless a digit or symbol beside it may be its word's
  swapped vowel (`dr1lls`).
- **No common passwords.** A password that is exactly one of the 10,001 most common passwords (SecLists'
  `10k-most-common.txt`, in the catalogue's `languages/en/common-passwords.json`; `pnpm common:passwords` rewrites
  it):
  - is never suggested;
  - is never added to My list;
  - is refused by the typing test;
  - has a Strength of the guesses it takes to reach it on that list.
- **A second opinion from zxcvbn, as a fourth badge.** Every password carries what the zxcvbn library (4.4.2) says
  about it: its crack time for an offline attack on a slow hash, read as very weak, weak, good or strong.
  - It runs in the browser, loaded only when first needed; nothing is sent anywhere.
  - Cards and the typing test work it out as the password appears.
  - My list works it out once, when the password is added, and saves it with the password and hint.
- **Difficulty** (0-100), from a rubric of eleven criteria across the modes, up to ten in one: size, typing speed,
  reach, row jumps, same-finger pairs, Shift and case, off-letter keys, pinky stretches and memory load. The full
  rubric is in the app.
- **Memorability** (0-100, on every card and list entry): how closely the password still looks like its hint.
  - Words that keep their full length score in full, shortened words the fraction kept, dropped words nothing.
  - Shorter passwords score higher.
  - Each word with a random swap costs a little; a deliberate swap costs nothing, as it comes with its word.

## Files

- `catalog.ts`: the catalogue (`src/catalog/`, the data this core reads) a front end installed at startup with
  `useCatalog` (`bundled()` for tep, and for the package as its default; `webCatalog()` for the web app; `complete()`
  for the tests), read through `catalog()` (its limits and budgets through `limits()`, its domains, such as the
  common passwords and each message file but `core.json`, through `domain(name)`, which throws when the domain was
  not loaded first), the domains loaded on demand (`loadDomains`, `domainsLoaded`), and the tables built from it
  (`derived`), rebuilt when another is installed. The presets, choices, rubric, bands and limits are the catalogue's (`shared/*.json`):
  the modules below read them through functions (`defaultRequirements()`, `strengthPresets()`, `rubrics()`), never
  module-level constants
- `messages.ts`: every sentence the core returns, formatted from the catalogue's messages
  (`languages/en/messages/core.json`, and `config.json` for `config/`, each other file read from its domain when the
  message is said): `msg(id, params)` keeps the tags, `plain`
  drops them, `msgNodes` reads one into runs of text and tags for the web's `<Message>`, `has` says whether a message
  exists, and `joinList`, `commas` and `formatNumber` join and write in the language's way. The syntax is in
  `src/catalog/README.md`. Only errors thrown for a caller's mistake stay English in the code
  (`src/catalog/coverage.test.ts` holds that)
- `keyboard.ts`: the keyboard model built from the catalogue's layout (`layouts/us-qwerty/layout.json`): each key's
  place and finger, the pinky stretches and far Shift keys, the rows of letters walks and key rolls run along, typing
  cost (`typing.json`), and the one walk over a text's key moves
- `ease.ts`: deliberate swaps for typing ease
- `grammar.ts`: sentence templates and every shape a sentence is drawn in, from the catalogue's grammar
  (`languages/en/grammar.json`: clauses, phrase starts, number placements and range, slot priorities and labels),
  and comfort-filtered pools of its word lists (`words.json`), cut by the comfort shares (`shared/presets.json`)
- `language.ts`: the language hooks, the English assumptions that are algorithms rather than data (the two-letter
  shape), one object per hooks id the catalogue's language names (the rules reader, the other hook, is in
  `ruleText.ts`'s `READERS`)
- `lengthModel.ts`: exact counting and uniform sampling under length limits
- `generate.ts`: drawing a sentence: plan selection, exact counting of the draw
- `validation.ts`: the shape of a site's requirements and the plain types they are written with, the defaults and
  labels (`shared/presets.json`), every contradiction in a set of them, each with a code, and the checks a finished password must pass
- `consistency.ts`: contradictions including what only planning finds, and the unreachable-target warning
- `swaps.ts`: the swap manager: the catalogue's swap sets (built-in, the user's own, the ease swaps), the built-in
  mappings, which are on under the user's settings, and the one rule for a swap of the user's own
- `twists.ts`: exact twist counting, and drawing twists
- `fromSentence.ts`: fitting, the one engine that makes every password from a sentence, drawn or the user's own
- `sitePresets.ts`, `ruleText.ts`: site rule presets and the pasted-rules parser. The parser's words and patterns are
  the catalogue's (`languages/en/rule-text.json`), compiled once for each catalogue; the order it reads in is English's
  rules reader, a language hook kept in `ruleText.ts` beside its code
- `modeProfiles.ts`: the options each typing mode fills in (`shared/presets.json`), and what they measure
  (`shared/measures.json`, written by `pnpm measure:modes`)
- `difficulty.ts`: the difficulty rubric (`shared/scoring.json`)
- `score.ts`: cold scoring of a password from its hint: memorability, difficulty, and the session's bits
- `strength.ts`: the Strength and Raw scores, from the password alone
- `common.ts`: a password's rank among the catalogue's most common passwords
- `engine.ts`: generation as one pure function of plain inputs: draw when there is no sentence, then fit
- `fitFixes.ts`: when no password can be made, the single changes that would make some, each tried twice with the
  engine on draws seeded by what is tried, within a fixed number of tries and one batch's fitting work between them,
  so the same inputs get the same fixes
- `pipeline.ts`: settings to engine inputs, and suggestions as shown (rescored for the typing mode, put in one of the
  sort orders); how long one piece of work may take before it is a failure (`slowMs`, 2 s), for both front ends
- `readings.ts`: a password's four scores and how they read (badge label, figure, band, sentence), how long an
  attacker needs for the bits, and the colour band and crack times of zxcvbn's words
- `choices.ts`: the choice lists and their words (app modes, comfort, separators, sort orders)
- `explain.ts`: the card's "Why?" sentences, shared with `tep g --explain`
- `zxcvbnReading.ts`: the zxcvbn library's crack time read as one of four words; it loads no data, so the package's
  zxcvbn entry loads nothing but zxcvbn
- `cache.ts`: the one memo (per object) and the one capped cache (per text) the modules share
- `random.ts`, `text.ts`, `typingTest.ts`, `fluff.ts`: randomness, text helpers (a sentence split into words of the
  language's alphabet and digits, vowels dropped), the typing test's maths, padding
- `devStats.ts`, `testRandom.ts`: measurement and seeded randomness for the tests and `pnpm stats`
- `index.ts`, `config/`, `zxcvbnEntry.ts`: the library's entry (its whole API) and its config format; a
  configuration's descriptions, value errors, problems and YAML comments are the catalogue's messages
  (`languages/en/messages/config.json`, ids `config.*`)
