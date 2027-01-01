# Design decisions

What the app does is in the READMEs (the root's, and one beside each part
of the code under `src/`) and `docs/algorithm-flow.md`. This file
holds the decisions behind it that the code does not make obvious: what was
decided, why, when, and where it lives. It describes the app as it is. A
decision that stops holding is removed or replaced in the change that stops
it; the history is in git.

A spec in `docs/specs/` is a working document (decided 2026-10-21): once it
is built, every decision in it that remains accurate is recorded here, in
a README or in the algorithm flow, and the spec, its plan and the audit
it acted on are deleted. `docs/TODO.md` keeps what is deferred and the decisions
to revisit, and `docs/ROADMAP.md` what is planned. An id such as H1 or L17 names an item of the 2026-10-21 audit,
whose checklist was deleted on 2026-10-22 once every item was built,
accepted or declined; each item's decisions are recorded here.

## Scoring

- **A score is a pure function of the password, and of its hint where it
  needs one** (2026-10-20, the user's rule). Strength and Raw come from the
  password alone; Difficulty and Memorability from the password and its
  hint; nothing from the session, the settings or this app goes in, so a
  password reads the same on a card, in My list and a year later. The
  exact entropy of the app's own choices, which needs the session's swap
  list, is the bits figure: shown only in the session, never saved,
  feeding no score. `src/lib/strength.ts`, `src/lib/score.ts`; the three
  attackers are in the algorithm flow, section 4.
- **A symbol at the edge of a hint word's match may be the separator**
  (2026-11-03, built 2026-12-10 with EP-M1.2). The aligner matched in place
  first, so a separator a swap could also make was read as a swap:
  `35#High#mops#water` read `#H` as "high" shortened and swapped and lost
  the words after it, `T#wyse#kyds` charged a swap for the initial, and
  `21$Fiery$akses$mash$scarv35` read `$s` as "scarves" swapped. With Auto
  drawing its separator, `#` and `$` are separators often. A match with a
  symbol at its edge is now also read without it (past the run of symbols,
  or stopping short of it), and the reading kept finds the most hint
  words, then reads the most letters and digits, then needs the fewest
  swaps, the match in place winning a tie (`@pples` is still "apples"
  swapped). Still a function of the password and its hint. `align` in
  `src/lib/score.ts`.
- **Raw reads repeated characters only, never sequences** (2026-10-20, the
  user's choice). `asdfasdfasdf` and `qwertyuiop` still read red, through
  Strength's bands, not through pattern detection in Raw, which stays the
  naive figure every strength meter gives.
- **Strength's habits, with their thresholds** (2026-10-20). A block typed
  again counts once plus log2 of the times: blocks of three characters or
  more from two copies, two-character blocks only from three, so `banana`
  and `cocoa` stay words. A walk of four or more letters along a keyboard
  row or the alphabet, in one direction, is one pick of 1,000; three-letter
  steps are common in English (`rst`) and are left alone. A password
  exactly on the 10,001 most common is log2 of its place on the list.
  `src/lib/strength.ts`.
- **A run of letters with no vowel is not English** (2026-10-22, audit
  L17). Strength read every run of letters as English at 2.3 bits a
  letter, so key rolls (`bvsd`, `HJK`) and two-letter words (`ht`, `Sr`)
  read as words: over the made-up noun list it averaged 13.25 bits against
  the tool's pick of 13.84, and an attacker who does not know the tool
  cannot do better on average than one who does. Now a run of two letters
  or more with none of a, e, i, o, u, y reads as consonants (one pick of
  20 each; a walk of three or more in it one pick of 1,000, since the
  reason walks start at four is English), at most an English word with one
  letter changed (its English reading plus log2 of its length plus log2
  26, so a misspelling such as `fqrns` is not random letters), and never
  below its English reading. It keeps the English reading beside a digit,
  beside `@ ! |`, or beside a symbol typed once with a letter on its far
  side, where it may be a word whose vowel was swapped out (`dr1lls`,
  `c@lm`, `knig#ts`); a symbol typed more than once is taken for a
  separator. Generic, a fact about English: Strength still uses no list,
  table or setting of this app. Measured on 100 seeded batches per
  setting: the defaults unchanged (100 % high, 0.2 % of cards change);
  Two-finger 99.2 % to 99.8 % high, One-handed and Minimal-quick
  unchanged. Below the card's bits, before and after: ten-finger with two
  made-up nouns 38.7 % to 16.5 %, one 8.4 % to 3.2 %; two-letter words 3
  5.0 % to 0.2 %; One-handed and Two-finger with made-up nouns 1 % or
  less. Walks still read low (`qwertyuiop` 11, `asdfasdfasdf` 11.6,
  `zxcvbnm` 7.8, `bvc` 10). Declined: a floor at the bits or the tool's
  lists (the rule above), an English dictionary (Strength has no word
  lists), and a table of letter pairs English never uses (`docs/TODO.md`, EP-20).
  `isNotEnglish`, `letterBits` in `src/lib/strength.ts`;
  `src/lib/strengthFloor.test.ts`.
- **Where Strength still reads below a card's bits, and why it may**
  (2026-10-22, audit L17). Three places, none a Strength undercount: a
  shortest plan (Minimal-quick, or the Minimal target), whose card's bits
  ignore the length window, with Strength never below the plan's exact
  figure plus the card's swap bits in any mode (Minimal-quick with two
  made-up nouns: 84 % below the card's bits, 0 % below the exact figure);
  made-up nouns with a vowel (`cviu`, `OIFD`), priced by the tool as one
  of 14,666 whatever their length, which look like English letters without
  a dictionary (ten-finger 3.2 % and 16.5 % with one and two, other modes
  1 % or less); and, at 1.2 % or less within 3 bits, swaps the bits count
  by where they landed that leave the text as long, and doubled letters
  read once. An attacker who does not know the tool tries short strings
  first, so for a short pick from a list that also holds long ones
  Strength's lower figure is the honest one. Without made-up nouns,
  outside shortest plans, at most 2 % of cards and 3 bits, held by a test
  until Auto drew its separator.
- **Strength against the bits with Auto's draw counted** (2026-12-10,
  EP-M1.2). The bits count the draw (3.3 bits at the defaults) and Strength
  reads the separator as it always has, one pick of 32 symbols, so the
  margin that hid the cases above is smaller. Measured on 100 seeded
  batches per setting, ten-finger without made-up nouns: below the card's
  bits 4.4 to 9.6 % of cards (glue the most), by at most 7.5 bits; below
  the bits less the draw 0.8 to 2.4 %, by at most 4.2. A shortest plan is
  never below the exact figure less the draw (0.8 % and 2.8 % of
  ten-finger cards below the exact figure itself, by at most 1.7 bits).
  The other modes use a space and are unchanged. Held by
  `src/lib/strengthFloor.test.ts`: against the bits less the draw at most
  3 % of cards and 4.5 bits, with the draw at most 13 % and 8 bits.
- **The zxcvbn reading is the library's crack time read as one of four
  words** (2026-10-20). An offline attack on a slow hash at 10^4 guesses a
  second: seconds or minutes are very weak, hours to weeks weak, months to
  years good, centuries strong. It names the library, is not one of the
  app's scores and sorts nothing. A reading saved with a My list entry is
  worked out again only when the estimator changes (`ZXCVBN_ESTIMATOR` in
  `src/lib/zxcvbnReading.ts`).
- **zxcvbn stays at 4.4.2** (accepted 2026-10-22, audit L11). It has had
  no release since 2017, but the badge names that library and its estimate,
  it runs offline, and it loads only when a reading is first needed (about
  400 KB gzipped, its own chunk). Moving to another estimator is a change to
  `src/lib/zxcvbnReading.ts` and a bump of `ZXCVBN_ESTIMATOR`, so the
  readings saved in My list are worked out again once.
- **The bits panel's green means "meets your target"; a badge's green means
  50 bits or more** (2026-10-20). The panel says its figure is for an
  attacker who knows the tool and that the badges assume one who does not.
- **Strength's word names its colour band, never a preset** (2026-10-21,
  M3). The presets, Everyday to Master password, are targets on the bits'
  ladder, for an attacker who knows the tool; Strength assumes one who
  does not and reads above a card's bits, by 14 bits at the median at the
  defaults, so when the tip named the highest preset reached, 99.8 % of
  default suggestions were named a preset above the one chosen and 37 % of
  batches of five showed "master password". The tip says high (50 bits or
  more), fair (40 to 49) or low, read off the same rounded figure as the
  colour, so word and colour cannot disagree; the Scoring page states the
  bands by number and says the presets are targets for the bits. The
  user's answers (2026-10-21): the words are high, fair and low, the
  recommendation over no word or the band's numbers; the Scoring page
  sentence drops the preset names. A badge with no word would leave its
  band, read by a screen reader, to colour alone; the presets' own words
  or zxcvbn's would put one word on two badges with two meanings.
  `strengthWords` in the catalogue's `shared/scoring.json`, read by
  `strengthWord` in `src/lib/readings.ts`.
- **A deliberate swap costs nothing** (2026-10-15, the user's decision). It
  follows from its word by one fixed rule, so it is not memory load; the
  measurement is under Generation, "Deliberate swaps, on by default".

## Generation

### Auto's separator, drawn once per password (2026-12-10, EP-M1.2)

- **Auto draws one symbol at random for each password** (the user's
  decision, first asked for by Dossier; TODO EP-1) from the allowed
  symbols that are comfortable to type (no pinky stretch while that rule
  is on, no far Shift while Keep Shift within reach is on), through the
  engine's random source (`crypto.getRandomValues`); with none, a space if
  the site takes one, else none. It replaces a fixed order (`;` whenever
  allowed, else a space, else the first allowed and comfortable of
  `. - , _`, else none), under which the separator was a fixed rule worth
  no bits. Space, None and a symbol chosen by hand are unchanged and draw
  nothing, so their passwords are the same as before. `autoSymbols`,
  `separatorsFor`, `drawSeparator` in `src/lib/generate.ts`; the draw is
  made at the start of each attempt in `fit` (`src/lib/fromSentence.ts`).
- **Never `@ ! |`** (2026-12-10, measured while building). Strength reads
  them as vowels (the language's `vowelStandIns`), so between words they make the words
  beside them read as English: `@` passwords read about 8 bits lower in
  Strength than the same passwords with `;` (55.6 against 63.9 at the
  defaults), and 44 % of ten-finger cards with two-letter words and `@`
  read below their bits. Without them, mean Strength is unchanged by the
  draw (64.3 to 64.1). A separator chosen by hand may still be one of them.
- **One draw for the whole password, not one per gap** (the user's
  decision, 2026-11-03). A separator that changed between words would be
  one more thing to remember at every gap, memory load the scorer charges
  for; one draw is one thing.
- **It counts toward the bits exactly, once per password**: log2 of the
  number of choices, 0 for one. Every choice is a single symbol, so it
  takes the same room and counts the same toward the symbol rule, and each
  choice multiplies the plan's count alike: the plan's bits are log2 of the
  count plus log2 of the choices (a "separator" row in the strength panel
  and `tep g --explain`), and Shortest cuts the windows where the count
  reaches 2^(target less the draw). A card's session bits are the cold
  figure plus the draw: the draw is a fact of the session's rules, not of
  the password, so it is added outside `scoreCold`, after its text cap.
  The package's `drawnBits` includes it.
- **The scores do not depend on the draw.** Strength, Raw, Difficulty,
  Memorability and the zxcvbn reading are worked out from the password as
  typed (and its hint), separator and all, and never see how it came
  about.
- **Each draw rules itself out of the rest**: closing marks and swaps
  never use the password's own separator (the edge trim would remove it),
  nor do padding's `!` marks or the length tag's symbol (a `%` separator
  gives a `$` tag). The swaps panel shows a swap blocked by the separator
  only when Auto has one choice; with several, it is used on the
  passwords that drew another.
- **Each suggestion names its separator** (`separator`,
  `separatorOptions`, `separatorBits`), and results carry the choices as
  `separators`; `tep g --format json` gives `separators` in place of
  `separator`, and each suggestion its own. A session saved before this
  no longer validates and is generated again.
- **Measured at the defaults** (100 seeded batches, 500 cards, against
  `;` chosen by hand): 10 choices (`# $ % ^ & * . , ? ;`), 3.3 bits; the
  plan keeps its template and expected length (28.8) and goes from 42.7 to
  46.0 bits, the cards' bits from 50.2 to 53.4 on average. Shifted symbols
  are choices unless Keep Shift within reach is on, so Shift presses rise
  from 1.5 to 4.4 a password and mean difficulty from 43.1 to 44.8;
  memorability (71.2 to 71.0) and Strength (64.3 to 64.1) are about
  unchanged. More bits can let a shorter sentence meet the target under
  other rules.

### One sentence, one engine (2026-11-26, 2026-12-01)

- **One sentence box, and every option works on every sentence** (the
  user's decision, 2026-11-26, first asked for by Dossier). The Generated
  Sentence and Custom Sentence tabs are gone: Generate draws a sentence
  into the box, the user may type their own or edit the drawn one, and the
  pill beside it says Generated or Custom. `GenerateInputs.sentence` is
  `null` (draw), a drawn sentence (keep it), or a string (the user's own).
- **One engine** (the user's decision, 2026-12-01). Drawing only supplies
  a sentence (`drawSentence`, `src/lib/generate.ts`: the plan, counted
  exactly, with room for the initials and two-letter words so the fitted
  passwords can still reach the target). Fitting (`src/lib/fromSentence.ts`)
  makes every password from it, generated or custom, with every option:
  the leading number, made-up nouns, two-letter words, Shortest, shrinking,
  small-word capitals, dropping, padding and Compress toward N. So the
  fitting options are always in force on a generated sentence, and the
  defaults shrink its long words. `generate()` lives in `src/lib/engine.ts`
  because it needs both halves, which may not import each other. Rejected:
  fitting a drawn sentence only when it does not fit, which left the
  fitting options doing nothing for a generated sentence.
- **No sentence fits the rules: the nearest is drawn and fitted**, with a
  warning (`nearestWarning()`, a message), in the web app, `tep g` and the package.
  Its plan is counted under the rules it was drawn for but judged against
  the target the user set, so it never reads as meeting a target it
  misses; and the kept nearest sentence says the same as the batch that
  drew it (the warning, and the same plan: `keptDraw`), so Refresh does
  not change the panel. Only a sentence fitting cannot make fit is an error. A configuration is
  refused only for its rules (`configProblems`); what stops a sentence
  being drawn (`drawProblems`) is a warning everywhere.
- **When fitting cannot make a password, the error names what would**
  (the user's decision, 2026-12-06, after UAT found `tep config` saving
  8-10 characters with 4 uppercase letters and 4 digits: fine on paper,
  but even the nearest sentence compresses no shorter than 11).
  `fitFixes` (`src/lib/fitFixes.ts`) tries single changes with the engine,
  twice each (drawing and fitting are random, so a value that works only
  now and then would otherwise come and go between runs), and offers only
  those that make passwords: up to three to the options
  first (the separator, glue, the leading number, made-up nouns, initials,
  two-letter words, and in `tep g` and the page the fitting options),
  since a site's rules usually cannot change; then up to two to the rules,
  each the nearest value that works (the lowest maximum, the highest
  minimum or count). It stops after a second, half the line for slow
  work, with what it has found. `tep g` lists them with the flag or
  config key; the page lists them under the error, worked out while
  "Working…" shows; the `tep config` review shows the problem and the
  fixes by line in place of the sample, leaves out the drawing warning
  (whose fix would be a second, different answer), and refuses to save,
  since `tep g` would make nothing from the file. Rejected: marking each
  choice in the wizard by generating for it, which costs a generation per
  choice and is random while answers are still open.
- **Compress toward N wins over Shortest** when both are set: N is a
  length the user asked for, Shortest a policy. Shortest shows as
  overridden beside it.
- **Made-up nouns in the user's sentence replace words on the tool's noun
  list** only, so a name the user wanted to keep is never replaced; a
  warning says when too few were found, counting the made-up nouns the
  sentence already holds. The hint's word is replaced by its position
  (`wordSpans`, `src/lib/text.ts`), so the hint and the password always
  change the same word: the second of a repeated noun, or one written
  with an apostrophe or an accent.
- **Shortest never shortens a sentence that is then padded**: under the
  minimum length, shorter words would only be padded back up.
- **Bits.** A card's bits are counted from its password and hint
  (`scoreCold`) for every sentence, so fitting and the swaps count. The
  strength panel's exact figure, `tep`'s `Plan:` line and the package's
  `drawnBits` are the draw's (the sentence's share before fitting, for the
  nearest draw under the rules it was drawn for); a card can be lower, and
  `fittedShortfallWarning` says when the passwords miss a target the draw
  reaches. The package's `Suggestion.bits` is given for every suggestion
  (the user's decision, 2026-12-02).
- **A swap is greyed only when it cannot apply** (the user's decision,
  2026-12-02), for any sentence in the box: when its letters are in no
  word of the batch's sentence as fitted (`Outcome.typedWords`, after the
  leading number and made-up nouns) in that order. Swaps match lowercase
  letters in the typed words; shrinking, initials and two-letter words
  only take letters away, which can bring a swap's letters together
  ("totems" typed "ttms" takes tt→t), so the letters need not be side by
  side in the word as written; an eased word is typed in its own spelling
  ("tweak" as "tweek"), which counts while deliberate swaps are on.
  Padding comes after the swaps. So a greyed swap could never apply (a
  plain "contains" test greyed about 1 % of the swaps the engine applied,
  found 2026-12-06). Before a batch is made from the box, its own words
  serve, and nothing is greyed while made-up nouns are still to come
  (`relevantTo`, `swapWords`, `src/components/TwistsPanel.tsx`).

### After the one-engine review (2026-12-06)

The user accepted every recommendation of the review of the one-engine
merge; where the review left the choice open, the outcome below was taken.

- **No migration from the sentence tabs.** The stored tab
  (`elegant-passwords:mode:v1`) and the Custom Sentence text in a stored
  session are no longer read: the session is kept only on the app's own
  origin, and an old session with passwords on screen never parsed anyway.
  A leftover key is ignored.
- **A made-up noun is one the tool put there**: drawn into a noun slot or
  swapped in. A word the user typed is their own word even when it is
  spelled like a key roll ("were", "trio", "port"), so it can take a
  capital, it does not count toward the made-up nouns asked for, and it
  does not stop the Shift-reach check (`madeUpAt`,
  `src/lib/fromSentence.ts`). An edited drawn sentence's made-up nouns
  become the user's words, and new ones are swapped in to reach the count.
- **Each card below the target is marked**, on its bits figure in the
  page ("…, below the 40-bit target", in the warning colour) and in
  `tep g`'s table and JSON (`belowTarget`). The batch warning still speaks
  only when no card reaches the target, which keeps it from showing in
  half the batches at a borderline preset.
- **The user's own sentence gets the target warning too**, with advice
  for a sentence of one's own (a longer sentence, fewer shrunk words,
  fewer initials and two-letter words), as the core-package spec promised.
- **A drawn sentence the rules no longer draw** (kept through a rule
  change its shape no longer fits, so it has no plan) gets a panel headed
  "Bits for this sentence" that says so and points to Generate, not the
  user's-own panel.
- **A new typing mode still draws a new sentence**: fitting could refit
  the kept one, but it would still be a sentence drawn for the old mode's
  options. A custom sentence stays.
- **`fitFixes` confirms each fix with a second trial.** Measured, 25 runs
  of min 10, max 12, three each of uppercase, lowercase, digits and
  symbols: one trial offered fixes of which 16 in 84 failed when applied,
  two trials 4 in 57. The search is bounded by counted work
  (`fitFixesWork` in the catalogue's `shared/limits.json`, one batch's
  fitting budget) and a fixed number of trials, never by the clock, so a
  loaded machine finds the same fixes.
- **`tep`'s drawing fixes say what they are for**: "To draw a sentence that
  fits exactly, raise the maximum length to 18 or more", since fitting
  makes passwords well short of it ("Raise the maximum length to 11" in
  the error when nothing can be made).
- **A minimum above the maximum names both ways out** when both make
  passwords, each tried twice with the engine on the sentence and options
  in force: `--min-length 20 --max-length 6` offers lowering the minimum
  to 6 as well as raising the maximum to 20.
- **`tep`'s JSON keeps `mode: "sentence" | "generated"`**: renaming it
  would break anything that reads it.
- **Which words became random initials counts for every sentence**:
  fitting draws them for the tool's sentences as for the user's own, so
  `scoreCold` adds log2 C(eligible words, initials) after a template match
  too (a made-up noun is not eligible there). Cards with initials from a
  drawn sentence count slightly more bits; the figure is still capped at
  the password's own text reading.
- **The mode measurements report the cards' bits** (each fitted password
  with its hint), not the draw's plan, and were rerun on 2026-12-06 at the
  Typical site rules, 600 suggestions per mode. Every mode is still easier
  in its own rubric than the defaults scored in it and meets its target:
  Two-finger 32.9 against 47.8, One-handed 37.2 against 52.4,
  Minimal-quick 47.6 against 53.6 (it was 38.2 against 49.8 before
  fitting typed drawn sentences). Rerun on 2026-12-10 with Auto's draw:
  Ten-finger 43.4 to 45.7 and its bits 49.9 to 53.3; the defaults scored
  in the other modes rose (One-handed 61.9, Minimal-quick 58, Two-finger
  48.5), while the modes themselves, which use a space, are unchanged.
- **Names**: `SentenceMode.tsx` is `Sentence.tsx`; the provider's
  `sentenceSource` is the engine's `SentenceKind` (`drawn` | `own`; the
  pill still says Generated or Custom); `MakeUpOptions` is
  `DrawnSentenceOptions`; the tab list's default class is `tabs`.

### The engine's budget (2026-10-21)

A batch of sentence-mode passwords at the worst permitted settings took
3.6 s on a desktop, 93 % of it scoring candidates the search then
discarded. Rather than guard that with a worker's time limit, the engine
was bounded:

- **The maximum password length is 128** (the user's decision), read from
  `maxLength` in the catalogue's `shared/limits.json` everywhere a length
  is named. A stored maximum above it is repaired on load. `maxTargetBits`
  is 256 and stays: it is bits.
- **A suggestion is scored once, after the duplicate check.** The search in
  `fitLength` finishes drafts without scores; `scoreCold`, `strengthBits`,
  `rawBits` and `checkRequirements` run once per suggestion returned.
  `src/lib/fromSentence.ts`.
- **At most three attempts per suggestion asked for**
  (`MAX_ATTEMPTS_PER_SUGGESTION`), down from ten, which was never measured:
  every sentence with variety to spare found its suggestions in one attempt
  each, and the attempts past three were spent on sentences that had run
  out, which the variety warning already says.
- **`collapseBlocks` compares indexes, not slices.** The Z-array of each
  suffix gives every block length's repeat count in one pass: quadratic
  with no allocation, against cubic with a slice and join per step. 133 ms
  to 1.1 ms for 500 characters. `src/lib/strength.ts`.
- **The engine caps the sentence at 512 characters** (`maxHintLength` in
  `limits.json`, checked in `src/lib/text.ts`), not only the fields and the
  CLI, with one message both front ends use.
- **The budget: the worst permitted batch answers in under 300 ms on a
  desktop.** Asserted in tests as counts (one scoring per kept suggestion,
  three attempts per suggestion), never as a wall clock in CI. Measured
  when built, median of five:

| Sentence | Maximum | Count | Before | After |
| --- | --- | --- | --- | --- |
| 500 characters | 128 | 20 | 769 ms | 152 ms |
| 250 characters | 128 | 20 | 885 ms | 224 ms |
| 60 characters | 32 | 5 (the defaults) | 26 ms | 10 ms |
| 500 characters | 256 | 20 | 3,631 ms | no longer permitted |

Not taken: building the twist variants once per candidate (`applyTwists`
builds a table up to three times per finished candidate, even for zero
twists). It is the lead if the budget is ever missed.

### Where generation runs (2026-10-21)

- **On the page's own thread, synchronously, inside the debounce.** The
  provider sets busy, waits 120 ms, then calls `runInputs` in the timer and
  sets the result. A change applied during the wait cancels the timer, so
  only the newest inputs run; nothing can arrive while a batch runs, so
  there is nothing to supersede. The Web Worker that ran generation before,
  with its queue, its 300 ms replacement, its ten-second limit and its
  inline fallback, was removed on the budget's measurement: a batch is
  made on Apply, Refresh, New sentence and page load, never per keystroke,
  and the typing test and the Scoring page already ran the scorer on the
  page's thread. `src/state/PasswordsProvider.tsx`.
- **The engine is a function, not a Promise.** A Promise that always
  resolved at once would be a hedge for a worker that returns only on a
  measured reason (`docs/TODO.md`, EP-25); the spec that brings one
  back makes the seam asynchronous then. The provider's `engine` prop is
  the seam for tests.
- **"Working…" paints before the stall.** Busy is set in the effect and the
  engine runs in a timer, so the browser paints the status, `aria-busy`
  and the dimmed old batch first; the 120 ms debounce is that yield and
  stays above a frame.
- **One mapping list per batch.** The provider memoises the applied
  settings' list on the mapping settings alone and `inputsFor` takes it,
  so the scorer's cache and the twist spellings, keyed on the list's
  identity, hold until a mapping changes. A cache keyed on the settings
  object inside `activeMappings` would have been hidden state in a pure
  function.
- **The price, accepted.** No net under the engine: a regression that makes
  a batch take seconds freezes the page for them. No Stop button. The
  stall is 10 ms at the defaults and 224 ms at the worst permitted
  settings on a desktop; a slow phone is estimated at four to eight times
  that and has not been measured.
- **Measured when built:** the worker chunk (69.8 KB gzipped) left the
  build and the page's chunk, which already carried the engine, is 0.6 KB
  smaller; navigation to the first batch on screen in the built app went
  from 435 ms to 326 ms (median of seven, twice); the 61 smoke tests pass.

### The opening capital (2026-10-21)

- **The capital is a word's first character, never after a swapped-in
  symbol** (`@Corns`), and it goes on the first word that can take it, for
  every sentence (2026-12-01, with the one engine; a typed sentence's was
  a random word): the start types fastest, one Shift then no case change.
  Fitting capitalises before the swaps, which match lowercase letters only
  (`applyUppercase` and `capitalOrder` in `src/lib/generate.ts`: the first
  ordinary word, or with Shift reach on one whose first letter
  capitalises in reach).
- **Only the capital's word is kept**: with the capital elsewhere (Shift
  reach, a two-letter form first) or not placed at all (a made-up noun in
  capitals meets the rule), the first word's start may be swapped. The
  cold scorer keeps the start of the twistable word that carries the
  capital, wherever it is, so the bits count what generation can make.
  At the defaults a seeded batch is the same passwords as before.

### Made-up nouns only by choice (2026-10-22)

- **No typing mode uses made-up nouns** (the user's decision, first asked
  for by Dossier). The default was already none; Two-finger and One-handed
  set one and Minimal-quick three. They are now used only when chosen, in
  the web app's Style options, `tep`'s `made-up` option or a config file.
  `src/lib/modeProfiles.ts`; a test holds every mode at none.
- **The profiles were re-measured without them** (`pnpm measure:modes`,
  600 suggestions at the Typical site rules), and the tuning rule kept: a
  value stays only if it lowers the mode's difficulty in its own rubric.
  Two-finger loses its capital initial (38.6 without it, 46.8 with it; it
  helped only beside a made-up noun) and Minimal-quick its glue (38.2
  against 41.6). In each mode's own rubric: Two-finger 33.0 to 38.6,
  One-handed 36.4 to 38.0, Minimal-quick 10.1 to 38.2 and 13 to 16
  characters. Every mode is still easier than the defaults scored in it
  and meets its target. A config with `options: preset` follows the
  profile, so an existing one now generates without made-up nouns.

### Slow work (2026-10-21)

- **Any one piece of work on the page's thread over 2 s is a failure**
  (the user's line; `slowMs` in `limits.json`, timed by `src/state/slow.ts`). Timed: a batch
  (the provider's engine call), a zxcvbn reading (the library call, not
  its lazy load) and the typing test's scoring of the password under test.
- **A failure shows a floating error until it is dismissed**: a snackbar
  in the error colour on every page, above the unapplied-changes bar when
  both show, naming what was slow and how long it took, with Dismiss
  (Escape inside it too). A newer failure replaces it. `SlowNotice`.
- **It shows when the work ends.** Work on the page's thread cannot be
  stopped part-way; the line makes a stall visible, it does not cut one
  short. A worker could stop it, at the price `docs/TODO.md` (EP-25)
  sets out.
- **The clock is the web app's.** `src/lib` stays free of one, and the CLI
  is unchanged: its wizard's 2 s line is `pnpm measure:wizard`. Nothing
  goes to the console, which the smoke suite fails on.

### Deliberate swaps, on by default (2026-10-15)

Built in `src/lib/ease.ts` (rule and table), wired through planning,
sampling, fitting, cold scoring, the card's "Why?" and the "Ease
awkward words with deliberate swaps" setting. 180 of the 2,242 list words
have a deliberate swap; 1,351 have an awkward move by the keyboard model.
About 30% of suggestions get at least one.

Deliberate swaps were first measured with each one charged like a random one (one
more item of memory load, 5 memorability points): the gain was mostly
eaten by the charge, so the setting started off. On 2026-10-15 the user
decided a deliberate swap is not memory load: it follows from its word by
one fixed rule. The scorer still recognises it from the hint (scores stay
a pure function of password and hint) but no longer charges it, and a
swapped word counts as kept whole ("cool" typed "cul").

Re-measured with the same method, old and new scorer on the same
passwords: 600 suggestions per setting at the defaults (balanced comfort,
2 swaps), confirmed on 6,000 (± one standard error); 2,000 for the
before/after pairs (each password with its untwisted deliberate swaps
undone).

| Defaults, 6,000 suggestions | swaps off | on, old scoring | on, new scoring |
| --- | --- | --- | --- |
| Mean difficulty | 41.62 ± 0.08 | 41.57 | 41.34 ± 0.08 |
| Typing alone (memory load left out) | 39.65 | 39.36 | 39.36 |
| Memorability | 73.60 ± 0.05 | 72.53 | 73.57 ± 0.05 |
| Same-finger pairs per 10 keys | 0.668 | 0.613 | 0.613 |
| Easy / Moderate / Demanding | 2,790 / 3,205 / 5 | 2,814 / 3,180 / 6 | 2,895 / 3,099 / 6 |

- 600 suggestions, the task's sample: difficulty 41.66 off, 41.36 on
  before, 41.13 on now; memorability 73.67 off, 72.54 on before, 73.72 on
  now; same-finger 0.70 -> 0.63. With no random swaps (6,000): 34.15 off,
  34.08 on before, 33.74 on now.
- Pairs (passwords that have a deliberate swap): 1.7 points easier on
  typing alone; net of memory load 0.9 before, 1.7 now (0.4 before, 1.6
  now with no random swaps). Memorability fell 5.6 points before and
  rises 0.4 now (shorter). About half get easier on the rounded score,
  half stay level at a cut-point, 2-4% land a point harder (a roll or row
  jump crosses a cut-point).
- Strict and relaxed agree: on vs off is 0.43 easier at strict and 0.42
  at relaxed, memorability unchanged.
- Decision: on by default. Difficulty is lower at every comfort level
  (about 2.5 standard errors at the defaults), memorability and bits are
  unchanged, and same-finger pairs drop 8%. The gain is small, since only
  a third of passwords get a swap. Settings saved before the option
  existed take the new default; ones saved with it keep their value.
- Comfort filter: unchanged at balanced. The ranking is typing cost alone,
  which the scoring change does not touch: ranked as typed, only 35 of the
  662 words the balanced share drops come back (and 35 others make room).
  Relaxed costs 3.3 difficulty points over balanced with swaps on (44.66
  vs 41.34) and swaps win back 0.4 of them; strict is harder still at the
  defaults (42.15: longer sentences reach 40 bits).
- The 169 words of the 2026-10-15 review: 107 were already back, and
  "blazing", "bleak" and "seize" are restored. The other 59 stay out:
  re-checked, none falls inside the balanced share as typed. Only two
  have a swap at all ("naive" -> "nayve", "vials" -> "vyals"), and both
  stay in the hardest 30%.

### Limits and caches

- **A password field holds at most 128 characters, a sentence or hint
  field 512** (2026-10-21, the user's limits; UTF-16 units). 128 is
  `maxLength` (`limits.json`), the longest password the tool makes, and holds the typing
  test's field, typed or pasted; 512 is `maxHintLength`, for the typing
  test's hint, both sentence fields, the CLI and the engine. Scoring a text
  is quadratic in places, and zxcvbn is not bounded at all (250 random
  characters 21.8 s, 128 about 1.1 s on a desktop), so the lengths are
  capped rather than left open.
- **A pasted rules text is at most 2,000 characters** (2026-10-22, audit
  L4; `maxRulesTextLength` in `limits.json`, UTF-16 units), in
  the web box (`maxLength`, and the paste) and in `tep` (`--rules`, the
  wizard's paste). Four times a hint, because a copied sign-up form
  carries labels, headings and advice round its rules; the longest real
  rules text in the tests is 240. Not for speed: reading is linear
  to mildly quadratic, measured on the development desktop at 512 / 2,048
  / 8,192 / 65,536 characters as 1.0 / 3.2 / 21.7 / 399 ms for the worst
  shape (one line of class words with no sentence end), and under 3 ms at
  2,048 for every other shape tried (checklists, symbol soup, random
  ASCII, random rule words, unclosed brackets, "or" chains), so a phone
  several times slower is far inside the 2 s line; the cap bounds the work
  and keeps the box to what a sign-up page shows. **Refused whole, never
  cut**: a cut paste would fill in the rules from its first part and drop
  the rest with only a note to say so. The one message is
  `rulesTextLengthProblem`'s ("The rules text is 5300 characters; 2000 is
  the most this tool reads. Copy just the password rules."): the web box
  shows it in the error colour, the text unchanged, until the text
  changes, and says when typing has filled the box; `tep --rules` is exit
  2; the wizard's prompt asks again. `parseRuleText` itself reads nothing
  of a longer text and names it in `unsupported`, so no route reads an
  unbounded text.
- **The paste box reads its text once per change** (2026-10-22, audit
  L4): a `useMemo` on the text, so the renders a fill causes read nothing,
  and a one-entry memo of the last text read, so a paste's fill and its
  preview share one reading and "Fill in" on previewed text reads none.
  The reading is `timed` ("Reading the pasted rules"), so work over 2 s
  shows the slow-work notice. `src/components/SiteRules.tsx`.
- The scorer keeps 400 cold scores, each mapping list 5,000 spellings; a
  full cache is emptied rather than evicted one entry at a time.
  `src/lib/score.ts`, `src/lib/twists.ts`.
- **Planning keeps 1,000 length models and drops the one used longest
  ago** (2026-10-21). A model holds only its counts, about 12 KB, because
  a pool's words grouped by length are built once per pool
  (`wordsByLength`, a `WeakMap` on the pool) and shared, read-only, by
  every model over it; each model used to copy them, 77 to 176 KB a
  model over a plan. 1,000 holds three plans at the widest lengths (288 shapes), so a
  Refresh, or a change and back, never rebuilds. Full, it is about 12 MB,
  where 400 unshared models measured 42 to 81 MB, and the clear-all cap
  of 400 it replaces never hit for two wide settings used in turn. The
  key is the comfort level, the digit count, the ease setting and the
  shape; the length window is not in it. Not taken: no cache (a plan at
  a maximum of 128 is 24 ms built against 3.6 ms cached on the
  development desktop, and a phone is several times slower); least
  recently used at 400 (under two wide plans) or 2,000 (no more hits than
  1,000); a cap in bytes (models differ by at most 15 times, and the count
  already bounds the cache near 12 MB). The groups being shared, `sample`
  must never write to them. `src/lib/lengthModel.ts`,
  `src/lib/generate.ts`.
- **The typing test scores the password under test once** (2026-10-21).
  Strength, Raw and the common-list check are memoised on the password,
  beside Difficulty and Memorability, so a keystroke costs a render and no
  scoring: at 500 characters 0.5-1.1 ms in jsdom, was 2.1-2.6 ms (122 ms
  before H1). Each key's time is read when its handler runs, so work per
  keystroke above the gap between keys would stretch the times the test
  reports; asserted as counts in `src/components/TypingTest.test.tsx`,
  never as a wall clock. `src/components/TypingTest.tsx`.

## Input and persistence

- **Copy never clears the clipboard** (accepted 2026-10-22, audit L16;
  to revisit, `docs/TODO.md`, EP-18), in the web app or `tep --copy`. A password left
  there can reach clipboard history, sync to other devices or be pasted by
  mistake. A page can clear it only while open and focused, cannot check
  the clipboard still holds the password without a permission prompt, so
  could wipe something copied since, and cannot mark the copy to skip
  clipboard history; nothing can recall a copy history already keeps.
- **Every write to the browser's storage reports whether it worked**
  (2026-10-20). Persistence is `saved`, `visit-only` (a shared origin) or
  `failed`; My list and the settings show an alert with Try again when a
  write fails, the entries stay on screen to copy, and Try again merges
  memory with what storage holds, so nothing is lost.
  `src/state/PasswordsProvider.tsx`.
- **My list is changed one change at a time on the list as stored**, read
  again just before the write, and a change another tab makes shows at
  once (the `storage` event), so two tabs adding at once both keep their
  entry. `src/state/selectedStore.ts`.
- **A stored session that does not parse is removed**, and the error
  page's button forgets the session and reloads; the validator checks
  every nested field a card reads. On a shared origin, a session or list
  an earlier version stored there is removed on load.
  `src/state/sessionStore.ts`.
- **A kept sentence is one the tool could have drawn** (2026-10-21): a
  template's shape, bare or with its number placed; each word as written
  on its slot's full list, whatever the comfort, so a change of comfort
  never refuses it; a number from 2 to 9999 without a leading zero;
  made-up nouns only in the noun slots before the first real noun. An
  empty word is on no list. A stored one that is not is dropped on its own
  with its edit, keeping the rest of the session, and a new one drawn,
  with no notice (the user's decision); it is not repaired, since it is
  the app's draw, not the user's choice, and a repaired sentence is a
  different one. The engine refuses one too, with an ordinary
  requirements message naming the button that draws a new sentence (the
  user's decision), so an empty word no longer crashes it. The outcome's
  own copy is checked for shape only, as nothing reads it back after a
  load. The price: a release that removes a word from the lists, or moves
  one between them, replaces the kept sentence of a tab open across it.
  `couldBeDrawn` in `src/lib/generate.ts`; `src/state/sessionStore.ts`.
- **A pasted choice of kinds is kept as that many named kinds**
  (2026-10-22, audit L1; the user authorised the recommendation). "At
  least 3 of the following 4: uppercase, lowercase, numbers, symbols" was
  read as all four required and said as understood. The rules are
  per-kind minimums, so the choice is kept by requiring N of the kinds
  listed: letters first (every password has them), then kinds the text
  requires anyway or an earlier choice kept, then the cheapest to type, a
  lowercase letter, an uppercase letter, a digit, a symbol; never a kind
  the text rules out. Chosen from the text alone, not the form, so the
  preview and `tep` say the same for the same words; a kind not kept
  stays as the form had it (a symbol already required stays, and still
  meets the rule). One line says what was asked and what was kept, "at
  least 3 of uppercase, lowercase, digits and symbols (kept as an
  uppercase letter, a lowercase letter and a digit)"; for one of two or
  more, "a digit or a symbol (kept as a digit)"; a choice met by letters
  alone sets nothing and says nothing. Not taken: all of them (says what
  the site did not ask, and costs a symbol, the hardest kind on most
  keyboards and the one the modes avoid); refusing it as not kept (the
  tool can keep it, and `tep --rules` would fail on the most common rule
  on the web); an "N of M" field (the generator, validation, checks, CLI
  fields, config file and both forms, for a rule minimums already meet).
  What it cannot keep is named under "Not kept", nothing of it applied:
  fewer kinds recognised than asked, too few left once the text's own
  exclusions are out, an unnamed count other than four. Read as a choice:
  "N of", "N out of M", "any N of", "N or more of", "at least N of the
  following (M) (categories / character types / ...)", "N character
  types", with the kinds after it or in the list under it, the usual four
  when a class word names none; kinds joined by "or" or "and/or"; "A-Z",
  "a-z", "0-9" as kinds. Not a choice: "one of each" (all), a count over
  one kind ("one of !@#$%"; "2 of the following special characters" is
  two symbols), "1 of your last 5 passwords". `src/lib/ruleText.ts`;
  `docs/algorithm-flow.md`, section 1b.
- **The web app keeps its settings as one configuration** (2026-11-18,
  the user's decision; built 2026-12-08): the config format `tep.yml` and
  the package use, as JSON under `elegant-passwords:config:v1`. Options
  are written as values, never `preset`, so a typing mode re-measured later
  does not change anyone's passwords; rules are written in full and no
  site, since the app does not remember which preset filled them. Read
  back, it is checked with the shared schema (`checkConfig`); a value that
  fails is left out, takes its default and is named in the reset notice,
  rather than losing the rest, and `readRequirements`' repairs run as they
  always did. The four earlier keys (requirements, sentence options,
  typing mode, swaps) are read once with their own repairs, written as the
  configuration, and removed only once it is written. The number of
  suggestions keeps a key of its own beside the order (2026-12-08): the
  config format has no count, and `tep` keeps both in its `output`
  section. So the browser loads zod, for the schema module only; the YAML
  reader never reaches its chunks (`src/boundaries.test.ts`).
  `src/state/configStore.ts`.
- **My list saves the configuration that made each password**, beside its
  hint (2026-11-18): the batch's, captured when the batch is made, so a
  card still on screen while a newer one is made keeps its own. An entry
  saved before, one restored with a batch whose inputs are no longer
  known, and one whose configuration fails the check have none, and keep
  their password and hint. Scoring never reads it: an entry reads the same
  cold, from its password and hint alone. `src/state/selectedStore.ts`.
- **Enter during IME composition never submits or runs**: both sentence
  fields, the typing test and its hint field.
- **Secrets only on the app's own origin** (2026-10-20, the user's
  decision): `src/state/README.md`, "What is kept, and where", and `src/state/storage.ts`.
  Until the app has a domain, My list and the current batch stay in memory
  on the shared Pages origin; the dev server's Tailscale address counts as
  the app's own (`.env.development`).

## Rendering

- **One context, and memo boundaries on the page** (2026-10-21). The
  provider keeps one memoised value, and every action in it is stable.
  The page component reads nearly all of it, so splitting it by how often
  each part changes would not stop the page rendering. Its heavy children
  instead render only when their own props change: the cards, the
  strength panel, the requirements form, the swaps panel and the site
  rules, none of which reads the context. The page keeps their props
  stable: the cards' context is memoised on the batch and the uppercase
  rule, Practise is one callback that reads the current column layout
  through a ref, and the swaps' sentence test is memoised on the mode and
  the sentence. My list's rows (`ListEntry`) take what they show as props
  instead of reading the context, and My list passes `removeSelected`
  itself, not a closure per row. A store with selectors, a context for
  busy alone and the React Compiler were rejected: the page selects
  nearly everything, and five explicit wrappers get the same gain.
  `src/App.tsx`, `src/components/SelectedList.tsx`,
  `src/components/SuggestionCard.tsx` (`ListEntry`).
- **The boundaries are held by counts, never a clock.**
  `src/App.renders.test.tsx` wraps each memo component's inner function
  with a counter; a component that is not a memo fails with its name, and
  a prop made fresh on each render (an inline object or closure) fails on
  the count. Dropping a boundary on purpose means deleting its test on
  purpose.
- **Busy still flips twice per batch.** The first flip paints "Working…"
  (see "Where generation runs") and renders the page component and the
  small consumers, no card, panel or row.
- **What still renders on every change:** `TypingTest`, `TypingMode`,
  `ApplyBar`, `SessionControls` and My list itself read the context, at
  under 0.15 ms each in jsdom (My list 0.1-0.4 ms), and the field a
  keystroke edits.
- **Measured when built:** in the production build in Chromium, a
  keystroke in the made-up sentence with 20 in My list went from 4.6,
  20.0 and 30.8 ms of work to 2.8, 12.1 and 17.6 ms at 1×, 4× and 6×
  CPU, and with My list empty from 3.9, 14.2 and 21.9 ms to 2.5, 9.8 and
  14.8 ms. Paired with the old build on a busier run when built, the 6×
  figure with 20 in My list went from 32.8-35.8 ms to 18.2-22.2 ms. The
  rows had cost about 0.2 ms each in jsdom on every change.
- **Dark mode is the `dark` class on `<html>`, set from the OS**
  (2026-12-27, the owner's O3 for every project on Lean, in Zirlyn's CSS
  architecture guide). No class means light, `class="dark"` dark, and
  `src/styles.css` has no `prefers-color-scheme` query: its dark tokens
  and styles are under `:root.dark` (or `.dark …`), and `color-scheme`
  follows the class. The app has no theme switch and gets none; it still
  follows the visitor's OS setting, as before. `public/color-scheme.js`,
  a classic script in `index.html`'s head (so before first paint; a file
  of its own, since the CSP allows no inline script), sets the class from
  `matchMedia('(prefers-color-scheme: dark)')` and keeps it in step when
  that changes. The `color-scheme` meta tag stays `light dark`, so the
  canvas before the stylesheet arrives matches the OS too. Without
  JavaScript the class is never set and the page is light, with no
  fallback: the app cannot run without JavaScript, and what such a
  visitor sees is the one `<noscript>` sentence, which a second copy of
  the dark tokens under `@media (scripting: none)` would only tint.
  `e2e/pages.spec.ts` checks the class at load and when the OS changes.

## Wording and presentation

- **One wording for each thing, the best fit kept** (2026-10-20, the
  user's decision). Disabled controls say why in visible text, not only in
  a tooltip.
- **Fun stays in the main navigation**, beside Passwords and Scoring
  (2026-10-20, the user declined moving it).
- **My list is a shortlist to choose from, not a vault**, and says so, with
  a pointer to a password manager.
- **Raw is the quieter badge** (muted, thin border), so it does not compete
  with the three scores.
- **A row of badges is one tab stop** (2026-11-03, the user's choice,
  deferred in both 2026-10 audits). A card had six stops (five badges and
  the bits figure), so Tab crossed about thirty on its way through a
  batch. The row now follows the pattern of the mode tabs: Tab lands on
  one badge (the last one focused, else the first), the arrow keys move
  along the row and wrap, Home and End go to the ends, and each badge
  opens its tip on focus as before; on a card the bits figure is the
  row's last item. A screen reader lost nothing either way: each badge's
  name is its whole reading. One stop that opens a single tip listing
  every reading was rejected (a long tip, unlike the hover's); so was
  leaving it. `TipGroup` in `src/components/controls.tsx`, used by
  `ScoreBadges` on the cards, My list and the typing test.

- **A typing mode changed by hand stays picked, marked as changed**
  (2026-11-18, the user's decision). Picking a mode fills in its options,
  which the user may then change freely, even against the mode. While any
  differs, the mode's button reads "Ten-finger (changed)" and Difficulty is
  still scored for it; each option that differs, the minimum swaps
  included, says what the mode sets it to ("Ten-finger sets this to
  Balanced.") with a Put back button for that one option, and pressing the
  mode again fills them all in. This replaced a single line, "The options
  differ from this mode's", and its button, which put every option back at
  once. The configuration needs no key for it: a mode whose options differ
  from its profile is the changed state (`changedFromProfile` in
  `src/lib/modeProfiles.ts`, the package's `changed`), so a saved
  configuration reopens marked the same way, and one whose mode is
  re-measured later reopens marked changed, which is true.
  `src/components/SiteRules.tsx` (`TypingMode`), `src/components/RequirementsForm.tsx` (`ModeChanged`).

## One core, two front ends

- **The web app and `tep` make and score passwords through the same code**
  (2026-10-20, the user's decision), so a change to an algorithm reaches
  both or neither. `src/lib` holds every algorithm in plain TypeScript, and
  the data they read is the catalogue's (`src/catalog`, "The configuration
  library" below); `src/state` and `src/components` are the web
  app, `src/cli` is `tep`, `src/prompts` the Fun page's prompts.
  `src/boundaries.test.ts` holds three rules: what each directory may
  import (`src/lib` names no browser or Node global, the CLI imports no
  React or web state, the web never imports the CLI); that the CLI reaches
  the engine only through `inputsFor`, `runInputs`, `presentSuggestions`
  and `scoreReadings`, the calls the web makes, and rebuilds no reading;
  and that for each site preset and typing mode the web provider and `tep`
  build the same inputs from the same settings. It also fails on any
  import cycle in `src`, type-only imports counted (2026-10-22, audit
  L12): a cycle of types still ties the modules so neither can be read or
  moved alone. That is why `Requirements`, `defaultRequirements`,
  `RequirementCheck` and `checkRequirements` live in `validation.ts`, which
  imports no engine module, rather than in `generate.ts`, which imports it;
  `generate.ts` re-exports them, so callers keep one import for
  requirements (2026-12-17: `requirements.ts` and `checks.ts` were merged
  into `validation.ts`, where one table of the fields now drives the type,
  the defaults, the range checks and the checks of a password).
- **The config model is the core's** (2026-11-18, built 2026-11-25):
  `src/lib/config/` holds the model and its version, the names of modes
  and presets, the field table with its value parsing and formatting, the
  zod schema (`check.ts`), the layering (`resolve.ts`, generic over where a
  value came from), the YAML reader and the writer. `tep` adds file
  access, atomic writes, its `output` section, its flags, the wizard and
  its line-numbered messages; the web app reads and writes the JSON form.
  `src/lib/config/` is the only part of `src/lib` that may import a package
  (zod and yaml), besides the package's zxcvbn entry.
- **A wording helper has one home** (2026-10-22, audit L12): `capitalise`,
  `lowerFirst`, `asSentence`, `asClause`, `withArticle` and `wordList` are
  in `text.ts`, which imports only the catalogue and the messages, so the
  validator, the checks, the CLI and the prompts take them without drawing
  in the scorer (`readings.ts`, the other candidate, imports it); a count
  in words is a plural message, not a helper (2026-12-17);
  the comfort levels in order are `comforts()` in `grammar.ts`, from the
  catalogue's comfort shares (`shared/presets.json`).
- **A figure, list or label the core defines is interpolated, never
  typed out** (2026-10-21): the web app's hints and the Scoring page read
  the class sizes, bands, key lists, speeds and preset and option labels
  from `src/lib` (`numberWord`, `largeNumber` and `andList` in
  `readings.ts` write them into a sentence), so the text says what the
  code does. Which score or level is which colour is decided only in
  `readings.ts`; the stylesheet paints the bands. A value a front end
  states is a named constant that the module owning it uses in its own
  code (2026-10-22, audit L18): the number's range (the catalogue's `grammar.json`),
  the word length (the catalogue's `words.json`, which the made-up nouns are cut to as
  well), `maxSentenceDraws` (`limits.json`; the engine draws again when
  fitting a new draw fails, eight sentences in all, the first included), `maxTargetDraws` (`limits.json`;
  it draws again when a new draw's plan reaches the target and fitting takes every card below it, three sentences in
  all) and `maxMappingLength`
  (`limits.json`, for both sides of a custom swap). The README stays static
  text and states none of them.
- **The three largest core modules are split only as a change needs it**
  (accepted 2026-10-22, audit L13): `generate.ts`, `score.ts` and
  `fromSentence.ts` (1,100, 729 and 765 lines on 2026-10-22). Each split
  takes out one responsibility (`docs/TODO.md`, EP-31). Small modules that
  held no responsibility of their own are the other way round: on
  2026-12-17 `requirements.ts`, `checks.ts`, `budget.ts`, `sort.ts`,
  `appModes.ts` and `passwordScores.ts` joined the modules that use them,
  and the three large modules shrank to 397, 455 and 559 lines.
- **The CLI modules the Fun page's prompt draws on stay free of Node
  APIs** (the field table, names, messages, constraints, the config writer,
  help), so the browser can run them; the boundaries test follows the
  browser's imports to hold that.
- **The Fun page has two rebuild prompts**, the app's and then the CLI's,
  which builds on the app's shared core by name instead of redefining it
  (2026-10-20, the user's decision). A test checks the CLI prompt's file
  list against `src/cli/`.
- **The Fun page renders its prompts' markdown with no sanitiser**
  (2026-10-22, the user's decision, audit L6): the markdown is built from
  the app's own constants, never from input, and the CSP blocks scripts.
- **The CLI modules the prompts read ride in the Fun page's chunk**
  (accepted 2026-10-22, audit L14). The page is loaded only when opened
  (about 98 KB gzipped with `marked`), never with the first page, and the
  boundaries test keeps those modules free of Node.

## The configuration library

The catalogue, `src/catalog/` (EP-M2.1, built 2026-12-17, the user's request "all configuration separated ... in
part preparation to easily support different languages"): the data the core reads, apart from the code that reads
it. What each file holds, the schema, the message syntax and how to add a language or a layout are in
`src/catalog/README.md`; these are the decisions behind it.

- **Named the catalogue, in `src/catalog/`.** "Config" already means the user's settings (`tep.yml`,
  `src/lib/config/`), which say *which* preset or swap a user chose; the catalogue says what they *are*, and a
  configuration names its entries by id. It is a leaf: it imports only itself and `zod`, and names no browser or Node
  global (`src/boundaries.test.ts`), so it could become a package without moving.
- **Three kinds of part**: `shared/` (limits, presets, scoring tables, measures: the same in every language),
  `layouts/<id>/` (a keyboard and its typing figures) and `languages/<code>/` (words, grammar, swaps, common
  passwords, the rules-text vocabulary, messages). A catalogue is one of each; the bundled one is `shared`,
  `us-qwerty` and `en`. Algorithms stay code; an English assumption inside one became data where data could carry it
  (an alphabet, vowels, an article rule, list words, the full stop). Cache sizes are tuning and stay code.
- **JSON, imported statically and checked at load.** Every file is JSON, so Vite, tsdown, Vitest and the package
  inline it; not YAML, which the browser bundle may not carry. `loadCatalog` checks each file with a strict zod
  schema (an unknown key is a mistake), then the files against each other (every word in the alphabet, every swap's
  characters on the layout, every message id the data names a message taking only the values the code fills in, ids
  and aliases naming one entry, weights adding up, patterns compiling with the groups the reader takes), and freezes
  the result. A failure is a `CatalogError` naming each problem's file and path.
- **Loaded at startup by each front end, read through one accessor.** The web app's `src/pages.ts` installs the
  catalogue with `useCatalog` behind the shell (below) and the error page shows a failure; the tests' setup file installs
  it for every test file. `tep` loads it inside `main` (`src/cli/bin.ts` passes the loader), not in `bin.ts`, so a
  failure exits 4 as a configuration error and a test can pass another catalogue. The package installs nothing: its
  entry names the bundled one the default (`setDefaultCatalog`), so a caller who imports one function still works;
  with none installed and no default, `catalog()` throws. The core reads only through `catalog()`, `limits()`,
  `domain()` and `derived()` (`src/lib/catalog.ts`).
- **A table built from the data is never a module-level constant**: a constant is computed at import, before startup
  installs anything. It goes through `derived(key, build)`, built once for each catalogue and rebuilt when another
  is installed; `src/lib/catalog.test.ts` installs other word lists, grammar, presets and vocabulary and checks the
  tables follow and come back.
- **Stable ids, never labels** (see "The command line"): every preset, typing mode, choice and swap set has an `id`
  and `aliases`, each id the slug its label gave, so a translated label renames nothing, `slugOf` is gone and the
  config format's version did not change.
- **One generic model for swaps.** Every kind is a swap set, `{ id, kind, label, one, rules }`, kinds `symbol`,
  `digit`, `spelling`, `custom` (the user's own, no rules) and `ease`; `label` is the set's heading in the swaps
  panel and `one` how a sentence names one of its swaps, both message ids. `src/lib/swaps.ts` is the one manager
  (`mappingSettings.ts` folded into it) and the only module that reads the swap data. Rules keep the `from>to`
  notation with a position written straight after `from` (`s^>z` at the word's end, `c!eiyhk>k` not before those
  letters): the spec put it after `to` (`c>k!eiyhk`), which collides with symbol swaps such as `l>!`. `from` is
  letters, so a mark or the first `>` is never part of it. Only the ease set takes positions; the user's own swaps
  stay `{ from, to }` pairs; a configuration's `swaps.off` keys (`a>@`) are unchanged. Order is data: seeded draws
  index into the sets.
- **The rules-text vocabulary is regex sources with named pieces and alternatives** (`patterns.ts`), expanded at
  load to exactly the patterns the reader ran before. Flags are not data: whether a pattern is global is how the
  reader uses it, and a `g` on a pattern it tests would make the test remember where it stopped. The loader counts
  each pattern's capture groups against what the reader takes.
- **Language hooks for the English assumptions that are algorithms**: the two-letter shape in `src/lib/language.ts`,
  and the rules reader's order in `src/lib/ruleText.ts`'s `READERS`, not on the hooks object, since `language.ts` is
  imported by the sentence code and the reader's types reach it: an import cycle. `language.json`'s `hooks` names
  them; the schema's `LANGUAGE_HOOKS` lists the ids the code has (`en`).
- **Every sentence is a message, by id.** An id is the message file's name in camelCase and the key
  (`core.warning.noSwaps`, `scoringPage.difficulty.text`): `core`, `config`, `cli`, `shell`, `web`,
  `scoringPage`, `prompts`. The syntax is a small part of ICU MessageFormat (`{name}`, `{n, number}`, `{items, list}`, plurals with
  `=N`, `#` and the locale's categories, and the tags `<code>`, `<strong>`, `<em>`, `<a href>`), with two departures:
  apostrophes are always literal, as English text is full of them, and a backslash escapes. `plain` drops tags (tep,
  attributes, the prompts' Markdown), `msg` and the web's `<Message>` keep them. A label's forms are messages of their
  own (a lookup's article, a count's plural), never regex surgery on the English; text.ts's `plural` went. A
  document's shape (help's columns, the Scoring page's tables, a prompt's headings and lists) stays code; each
  paragraph, cell and comment is a message. Messages are parsed once for each catalogue, when first said, and the
  locale's `Intl` objects made on first use, so `tep`'s startup did not slow (233-235 ms for `tep g -n 5`, as before).
- **A base, and domains loaded when a page needs them** (user decision, 2026-12-17): one catalogue built whole at
  startup put every file in the web app's first chunk, the Fun page's 127 kB of prompts and the 143 kB of common
  passwords included, and grew it from about 600 kB to 881 kB. So a catalogue is a base, the files every page of
  every front end reads (the shared part, the layout, the language's words, grammar, swaps and `core.json`), and
  domains, one more file each, scoped to what reads it: `commonPasswords`, `ruleText`, and each other message file
  (`messages.config`, `messages.cli`, `messages.web`, `messages.scoringPage`, `messages.prompts`). Each domain has
  its own schema and checks and is checked when it is installed. A front end's source gives each domain it offers
  as a file or as a loader (a dynamic `import()`, a chunk of its own): tep and the package (`bundled.ts`) give theirs
  as files and stay synchronous, leaving out the web's three message files; the tests (`complete.ts`) give all; the
  web app (`web.ts`) gives `web.json` as a file and loads the rest when a page lists them in its needs
  (`PAGE_NEEDS`, `<Needs>`), starting its first pages' at startup. `<Needs>` waits in a committed render, showing
  the loading line, rather than suspending: a Suspense boundary renders a suspended tree more than once before it
  commits it, and the Passwords page's first render moves settings saved under the earlier keys once, saying which
  it reset (the e2e caught the notice lost). The data in the base names only `core.*`
  messages, checked with the base, so a page shows every label the data names before any domain is loaded. Code
  reads a domain through `domain(name)`, which throws, naming it, when it was not loaded first: a page that forgets
  a need fails in its tests, not with stale data. Domains belong to their catalogue (a `WeakMap`), so a test that
  installs another catalogue reads that one's. The common passwords are a domain although the Passwords page reads
  them at once: they load in parallel with its first render, out of the first chunk. The first chunk went from
  880.6 kB (300.8 kB gzipped) to 633.0 kB (201.8 kB gzipped); the domains' chunks are below ("Sizes").
- **The layout before the app** (user decision, 2026-12-18): with the domains apart, the first file was still the
  whole Passwords page, the base and zod, 201.8 kB gzipped, and nothing showed until it had arrived. Now the first
  file is a shell (the header, the navigation, the error page), and each page's code and the catalogue are chunks
  behind it (`src/pages.ts`): 247 kB, 79 kB gzipped, 70 of them React. The shell's words are a file of their own
  (`shell.json`), read before there is a catalogue and checked when it arrives. For that the domain store and the
  names left `load.ts` and `schema.ts` (`store.ts`, `names.ts`), so reading a message takes no zod. A loading
  animation shows from the HTML on, in one element that React never redraws, so it does not restart when the layout
  appears; a 200 ms wait, in the stylesheet, keeps it out of cached loads. On a throttled slow 4G (1.6 Mbit/s, 150 ms,
  a processor at a quarter speed) the layout came at 0.9 s, from 1.7 s; on fast 4G (9 Mbit/s, 60 ms) at 0.36 s, from
  0.62 s. The first passwords came at about the same time as before (2.7 s from 2.9 s, and 1.5 s both): the page
  needs the same data as ever. zxcvbn (398 kB gzipped) still loads once the first cards show: it holds nothing up.
- **The web app's messages are its own**: `shell`, `web`, `scoringPage` and `prompts` are domains only the web app's source
  (`src/catalog/web.ts`) and the tests' offer, so `tep` and the package carry only `core`, `config` and `cli`. The
  web app keeps `cli`: the Fun page's CLI prompt shows tep's real output.
- **What stays English**: an error thrown for a caller's mistake or a broken invariant (read in a stack trace),
  identifiers, notation, words quoted from elsewhere (Node's, the YAML reader's, zod's), `index.html`'s title, and
  three texts that must work without a catalogue: the web app's error page (it also shows a catalogue that failed
  its check), and `tep`'s report of that failure and its last-resort report of a bug. `src/catalog/coverage.test.ts`
  scans the core and both front ends for a string or JSX text of two or more words and fails on any outside that
  list. TypeScript 7's compiler has no in-process parser, so the scan reads the code with Vite's (oxc).
- **The package's API did not change**: its constants (`APP_MODES`, `TYPING_MODES`, `SITE_PRESETS`,
  `STRENGTH_PRESETS`, `FIELDS`, `DEFAULT_CONFIG`) keep their names and values, describing the bundled catalogue, built
  when the package loads; `loadCatalog`, `loadDomains`, `useCatalog`, `CatalogError` and the catalogue's types were
  added. The package's entry names the bundled catalogue the default, read until a caller installs another.
- **Built one phase at a time, behaviour pinned**: each phase moved one kind of data and ended with a golden master
  (every password drawn under a seed, reading, rules-text result, configuration error, tep output, prompt and page)
  unchanged, so English stayed byte for byte the same. Where a phase had to change a prompt document's text (it
  cited moved code), the comparison took a list of the exact edits. The golden master, a local file, was retired
  when the work shipped.
- **Sizes**, against the build before: `dist/` 1,894,563 to 2,075,385 bytes (the first chunk now carries the
  Scoring page's and the prompts' messages, which the loader checks at startup); `dist-cli/tep.mjs` 894,488 to
  1,154,172; `packages/core/dist` 381,299 to 654,661. The growth is the data as JSON (the common passwords as an
  array rather than one string), the schema and the loader, and the messages. With the domains (above), the web
  app's first chunk is 633.0 kB (201.8 kB gzipped), and each domain a chunk of its own: `common-passwords` 73.2 kB,
  `prompts` 126.3 kB, `cli` 27.0 kB, `scoring-page` 11.6 kB, `config` 7.8 kB, `rule-text` 6.5 kB; `dist/` is
  2,083,142 bytes. `tep.mjs` is 1,170,404 bytes and the package's `index.mjs` 621,560 (from 1,162,627 and 592,825
  built from the same tree before): the bundler now writes the JSON inline, one tab deeper on each of its lines;
  without the indentation tep is 4 kB smaller and the package 6 kB larger (the domain loader).

## The core as a package

`@salientform/elegant-passwords`: how to install and call it is in
`packages/core/README.md`. Asked for by Dossier, whose password dialog
builds on it (2026-10-22).

- **The name is `@salientform/elegant-passwords`** (2026-11-03, the
  user's choice; `tep` is taken on npm).
- **Built from `src/lib`, in this repository** (2026-11-03): nothing
  moved to a workspace. `src/lib/index.ts` is the only entry and the
  package's promise; every other module is internal and free to change.
  `packages/core/` holds only what publishing needs: `package.json`, the
  README, and a tsdown config that builds the index and the zxcvbn entry
  to ESM with type declarations, with zod, yaml and zxcvbn left as
  dependencies (`pnpm build:package`, `pnpm pack:package`). The app keeps
  importing `src/lib` directly. Moving the core into `packages/core/src`
  was rejected: it would rewrite every import in both front ends for no
  gain, since the boundaries test already keeps the core apart.
  `src/lib/package.test.ts` builds it, imports the build in plain Node,
  resolves, generates and scores, and holds that the declarations name
  only the index's exports and the main entry imports only zod and yaml.
- **The API speaks the config file's vocabulary** (2026-11-18, the
  user's decision): `max-length`, `ten-finger`, `strength: strong`, never
  the engine's `maxLength` or `targetBits: 50`, which stay internal.
  `resolveConfig` checks and layers a configuration and gives every
  problem at once, each naming its keys, and fixes nothing to fit; a
  warning does not stop it. Its `Settings` and a `DrawnSentence` are
  opaque, plain data, safe to keep and to send between threads.
  `generate` never throws for a configuration's problem.
- **zxcvbn is on an entry of its own**, `./zxcvbn`, loaded on first use
  (about 400 KB gzipped), so a caller that never shows the badge never
  loads it. It wraps `zxcvbn` 4.4.2 as a dependency until zxcvbn-ts is
  merged into the core (2026-11-18, the user's choice: the package ships
  first; `docs/TODO.md`, EP-3); its API does not change then.
- **Versions** (2026-11-18, the user's decision): `0.1.0` first, `1.0.0`
  once Dossier's dialog runs on it, then semver, where a change to
  anything the index exports is a major version. The config format's
  version is separate ("Config files").
- **Not published yet** (still open, 2026-11-18): the user registers the
  npm organisation (`docs/TODO.md`, EP-4), and whether and when to publish
  is to be discussed. Until then Dossier depends on the packed tarball or
  on `file:../elegant-passwords/packages/core`.

## The command line

What `tep` does is in `src/cli/README.md` and the CLI pages (`docs/cli/`); `docs/TODO.md` lists the
decisions taken on the recommendation alone, to revisit once it is in use.

- **`--typing-mode` is the typing mode** (`TypingMode`); `--sentence -`
  gives the user's own sentence in place of a drawn one, and the sentence
  options (shrink, padding and the rest) fit either, so they are taken
  with or without it (2026-12-02). Every preset, typing mode and choice
  has a stable `id`, its name in a configuration and on the command line,
  and `aliases`: each id is the slug its label gave before ids existed
  (2026-12-17, EP-M2.1), so a translated label renames nothing and every
  existing configuration still reads; a test fails if two collide.
  `quick` is the typing mode's id; `minimal-quick`, from its label, is an
  alias, as are `master` (master-password) and `keep` (the shrink style
  `none`).
- **`tep` never generates from, saves or carries forward settings that
  contradict each other, and never fixes them quietly** (2026-10-20). The
  web form's automatic fixes (`settleRules`: a maximum raised to fit, the
  separator set to Automatic) are not applied. `configProblems` in
  `src/lib/consistency.ts` is the check, whatever the sentence: what
  `ruleProblems` finds, with the fields involved. What stops a sentence
  being drawn (`drawProblems`: the rules, then `planProblem`) is a warning,
  not a contradiction: `tep g` draws the nearest sentence and fits it
  (2026-12-01). A mode profile's "space if allowed" separator is
  the profile's own rule, not a fix, and is kept.
- **A strength target the rules cannot reach is a warning, not a
  contradiction** (2026-10-20, the user's decision): `tep g` makes the
  strongest passwords the rules allow and says on stderr how many bits they
  reach; the wizard marks the target and lets it be chosen. `warningsOf`
  returns it.
- **Settings are layered, each layer replacing only the fields it states**:
  the defaults, then the config file (its site preset, its `rules`, the
  mode's profile, its own `options`), then flags in the same order. The
  file is `-c <file>` or `./tep.yml`, with no parent-directory search and
  no global config. `--typing-mode` over a file's own options replaces
  them with the mode's profile, as picking a mode does in the web app.
  `src/lib/config/resolve.ts` layers and records where each value came
  from (`src/cli/resolve.ts` adds the count and the order), and every
  message names it (`--max-length 10 (flag)` against `min-length 12
  (tep.yml:5)`).
- **Flags take `--x v` or `--x=v`, never a bare `x=v`**, which would be
  ambiguous beside a file name. Options a typing mode has no use for are
  accepted with a warning naming the reason, not refused.
- **A sentence is never an argument**: `--sentence -` reads one line from
  stdin, or prompts with echo off at a terminal, as an argument would land
  in shell history and `ps`.
- **At a terminal, the table prints each password's hint under it**, and a
  dim first line names the config file the settings came from.
- **Piped output is the passwords alone**, one per line and one by default
  (five at a terminal), so `tep g | pbcopy` works; the config note goes to
  stderr. `--explain` with no `--format` prints the table, as plain output
  cannot carry the why.
- **The JSON is a documented interface with stable names**: `strength` and
  `raw` are the scores, `bits` the session's figure (2026-10-20); warnings
  stay strings, their lines joined by newlines, since a structured shape
  would change the interface.
- **No clipboard tool is an error, never a silent no-op**, as in the web
  app. `--copy` tries `pbcopy`, `wl-copy`, `xclip` and `xsel` by platform
  and session, and does not clear the clipboard afterwards.
- **The exit codes are one list**, in `src/cli/errors.ts`, which the help
  line is built from: 0 done, 1 a bug or a failed tool, 2 usage, 3 a
  contradiction or a sentence that cannot fit, 4 a config file, 130
  interrupted.

### Config files

- **Version 2 names the modes** (2026-11-18, the user's decision):
  Sentences and Keyboard patterns are the **app mode** (`app-mode`,
  `sentences` the only value and the default until Keyboard patterns is
  built, `docs/TODO.md`, EP-2); what was the mode is the **typing mode**
  (`typing-mode`), which serves every app mode. Version 1's `mode` reads
  as `typing-mode`, and the writer always writes version 2; `--mode` fails,
  naming `--typing-mode`. A configuration never holds a sentence, nor
  whether one was given: that is an argument at the moment of generating.
  A key added keeps the version; a key removed or renamed moves it, and
  earlier versions still read. The package's format is `tep`'s less
  `output`.
- **`options: preset` stores only the typing mode**, so a re-measured
  profile reaches an existing config; "Set each option" in the wizard
  writes every option, fixed. A file written by `tep config` leaves out the
  options its typing mode has no use for, so `tep g` never warns about its
  own file.
- **Checked with a zod schema after `yaml`'s parser**: unknown keys, wrong
  types and out-of-range numbers are errors with the file, line and key
  (exit 4), and "did you mean" for near misses. YAML anchors and aliases
  are errors too, as is anything that does not read as plain values.
  `version` is required, and a newer one than the CLI knows says to
  upgrade. A file that parses but contradicts itself is exit 3, naming its
  keys and lines.
- **A config holds no secret, no sentence and no password**, and is written
  0644, atomically (a temp file in the same directory, then a rename).
  Mappings and sentence options may be set by hand; the wizard does not ask
  about them and keeps them as they were.

### The wizard

- **Interactive only**: with stdin not a terminal, `tep config` exits 2 and
  points at the file format. Ctrl+C writes nothing.
- **No answer can contradict another.** A choice is allowed when the
  answers so far, the choice, and the loosest value of every question not
  yet answered pass `configProblems`. A choice no sentence can be drawn
  for (`drawProblems`) is allowed, marked "no sentence tep draws fits, so
  the nearest would be drawn and fitted", and the review says the same
  with the problem and its fix (2026-12-02). The loosest values are fixed in
  `src/cli/constraints.ts` (the widest length window, every symbol, spaces,
  nothing required, the Minimal target, relaxed comfort, no initials,
  two-letter words or made-up nouns, Automatic separator); a property test
  walks the wizard at random and proves they always leave a way to finish
  (confirmed by the user, 2026-10-20). A choice not allowed is shown dimmed
  with the answer that rules it out; a question left with one choice is
  stated, not asked; a number's range is shown, found by binary search
  where a field is monotonic (a test proves which are) and by checking
  every value elsewhere.
- **A contradiction that gets through is a bug, and says so**: after each
  answer the wizard checks again, and a problem is shown at once in red,
  the answer dropped and the question asked again without it. The wizard
  never moves on, reviews or saves while one stands.
- **Shaping a question may take up to 750 ms on a typical laptop**
  (2026-10-20, the user's decision, first set at 333 ms). Each choice is
  checked with `configProblems` and, for its warning, `drawProblems`;
  shapes that cannot fit the length window are
  skipped before their length models are built, and results are
  remembered; the slowest question measured 151 ms of wall time on a
  desktop (Ryzen 9 3900X, WSL2, Node 24; seed 3, "Strength target", 148
  length models), 2026-10-21.
- **The budget is held as work in the suite, and timed by hand**
  (2026-10-21). The random walk in `src/cli/walk.test.ts` counts, from one
  answer to the next question, the plannings the CLI asks for
  (`drawProblems`) and the length models built, through two `vi.mock`
  factories in the test, and fails a question over 400 of either: about
  twice the worst measured (183 plannings, 181 models) and well inside the
  planning cache's 1,000, so one question never pushes out the models the
  next relies on. It also asserts the worst question did at least one of each,
  so the counters cannot stop counting unseen. No time is asserted in the
  suite or CI: the CPU time it used to assert measured the run, not the
  wizard, and a coverage run of the whole suite reached 81 to 94 % of the
  budget for a question that takes about 150 ms alone. `pnpm
  measure:wizard` runs the same walks on fresh caches and takes each
  question's wall time: 750 ms (`QUESTION_BUDGET_MS`) is the target,
  printed beside each time, and the questions over it are named; a
  question over 2 s (`questionFailMs()`, the catalogue's `slowMs`) fails it (the user's decision,
  2026-10-21). It is run by hand on an idle machine before merging a
  change to `src/cli/constraints.ts`, `src/lib/consistency.ts` or the
  planning in `src/lib/generate.ts` and `src/lib/grammar.ts`, never in
  CI. The price: a change that makes each planning or each length model
  slower at the same counts passes the suite and is found only by `pnpm
  measure:wizard`; and the ceilings catch a change in kind (planning in
  full, which built 1,142 models in one question), not a creep of 20 %.
- **The review numbers every answer** (one line per option when set one by
  one); a typed number changes that line, `s` saves after one more check,
  `q` leaves. On the review a line is shaped by every other answer, and a
  choice another line rules out names it; a blocked choice cannot be taken
  (2026-10-20, the user's decision), so the user changes the line that
  blocks it first. Changing the mode while options follow the preset
  updates them; with options set one by one, the new mode's preset is
  offered only when it fits the rules.
- **Esc means back** (2026-10-20, the user's decision): from a line to the
  review unchanged, and out of the review without saving. The prompter
  listens for the key itself, as the prompt library reports Esc and Ctrl+C
  alike. During the first questions Esc stops like Ctrl+C: there is no
  earlier question to return to, and going back one would need the first
  pass restructured as a list of steps with a history.
- **A pasted rule the wizard cannot keep is never dropped in silence**
  (2026-10-20, the user's decision): it is named as it is dropped and
  listed on the review for as long as the answer differs from the text. A
  loaded file's value that cannot be kept is treated the same way, and a
  loaded file that contradicts itself opens with the conflict named and the
  later question asked again.
- **Help lists the modes in the core's order.**

### Build

- **One ESM file, bundled by tsdown**, with its dependencies (`yaml`,
  `zod`, `@clack/prompts`) inlined, so `dist-cli/tep.mjs` needs only Node
  24. The dependencies stay inside `src/cli/` so they can be replaced
  (`docs/TODO.md`, EP-22).
- **Not on npm**: the package stays private and the name `tep` is taken.
  `pnpm link:cli` builds and links `~/.local/bin/tep` instead of `pnpm
  link`, which from pnpm 10 on adds a directory to the project's
  dependencies.
- **Randomness is `crypto.getRandomValues`**, as in the browser. No
  `--seed` flag, no network, no telemetry, no update check.

## Build and deploy

- **The checks live once, in `check.yml`** (2026-10-22, audit L9): a
  reusable workflow (`on: workflow_call`) that `ci.yml` calls on every
  branch push and pull request and `pages.yml` calls before `build`
  (`needs: check`), so a deploy runs the same checks as CI, the browser
  suite included. Its job holds only `contents: read`, and `pages.yml`'s
  calling job grants no more, though that workflow grants `pages: write`
  and `id-token: write` for the deploy. The callers own the triggers and
  the concurrency; in the checks list the job reads `check / check`. A
  workflow cannot run locally, so `src/workflows.test.ts` holds that shape.
  From 2026-11-11 to 2026-12-31 the checks included Workspace Wayfinder's
  (`pnpm workspace:check`), which its committed tarball let CI install.
  The workspace is a private repository of its own since, which CI cannot
  read without a token, so its checks run where its folder is.
- **The Content-Security-Policy is a meta tag** added to the built page
  only, since the dev server needs inline scripts. GitHub Pages sends no
  headers the app can set, a custom domain included.
- **The built app refuses to run in a frame** (2026-10-22, audit L7). A
  meta-tag policy cannot carry `frame-ancestors` (browsers ignore it
  there, and `X-Frame-Options` too), so any page could frame the app and
  lay its own over it. At start-up, before React, `src/frameGuard.ts`
  checks `window.top !== window.self` (an access that throws counts as
  framed); framed, nothing is mounted and the root holds a notice, a link
  that opens the app in a new tab and the address to type. The link is
  `target="_blank"` with `rel="noopener noreferrer"`, not `_top`: a
  sandboxed frame may not navigate the page above it, and a new tab shows
  the app's real address. Only in the production build, as the CSP is:
  preview panes frame the dev server (a served build refuses frames). The check is in the bundle because the CSP forbids
  inline scripts. The notice is plain DOM, not static markup in
  `index.html` (a script would be needed to show or hide it either way)
  nor React (a root for one paragraph and a link); it uses no
  `innerHTML` and no inline style (its look is `.framed-notice` in
  `styles.css`). The proper fix is the header
  `Content-Security-Policy: frame-ancestors 'none'` on a host that sends
  one (`docs/TODO.md`, EP-24).
- **The smoke suites are the check that the built app works under the
  CSP**, on ports of their own: 14272 the build, 14273 the dev server.
  The framing test needs no port: its framing page is served by request
  interception on `https://framer.test`, granted local network access,
  which Chromium requires before a page off the local network frames one
  on it.
- **The unit suite runs in Node's default heap** (2026-10-21). It passes
  at 256 MB, and at 128 MB, a file at a time; the 4 GB flag of 2026-10-16
  was for a planning cache with no cap and came out when the cap, `mayFit`
  and the shared word groups had made it unneeded. No heap ceiling is set
  instead: it would also fail on growth in jsdom or Vitest, with an error
  that names no cause, and the planning cache's bound is asserted by
  count in its tests.
