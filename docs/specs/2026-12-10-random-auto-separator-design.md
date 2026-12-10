---
state: draft
summary: >
  Auto draws one separator at random for each password, from the allowed symbols that are comfortable to type, and
  the bits count the draw exactly (log2 of the choices, once per password); with none it is a space if allowed, else
  none. Space, None and a symbol chosen by hand are unchanged. The cold scorer learns to read a symbol a swap could
  also make as the separator.
evidence: TODO EP-1 (asked for by Dossier, 2026-10-22; one draw per password, the user's decision of 2026-11-03).
---

# Auto draws a random separator

**Milestone:** EP-M1.2

From `docs/TODO.md` EP-1, asked for by Dossier, whose password dialog uses the core as a package (EP-M1.1). A first
build on 2026-11-03 (branch `feature/random-auto-separator`) predates the one engine and was never merged; this spec
takes its decisions, measured again against today's code, and its scorer fix.

## 1. Goal

Today Auto is a fixed order: `;` when the site allows it (and it is comfortable), else a space, else the first allowed
and comfortable of `. - , _`, else none. A fixed rule is worth no bits: an attacker who knows the tool knows the
separator. Auto instead draws one symbol at random for each password from every symbol the rules allow and the comfort
rules permit, so the separator is a choice the attacker must guess, and it counts toward the bits exactly.

## 2. The choices

`separatorsFor(req)` in `src/lib/generate.ts` replaces `resolveSeparator` and `automaticSeparator`:

- **Auto**: `comfortableSymbols(req)`, the allowed symbols with no pinky stretch while that rule is on and no far
  Shift while Keep Shift within reach is on, in the allowed set's order. With none, `[' ']` if the site takes spaces,
  else `['']`. Never a problem, whatever the rules, as today.
- **Space, None or a symbol chosen by hand**: that one, checked as today (`separatorProblem` throws).

At the Typical site rules (`! @ # $ % ^ & * - _ . , ? ;` allowed):

| Typing mode | Separator | Auto would draw from | Bits |
| --- | --- | --- | --- |
| Ten-finger | Auto | `@ # $ % ^ & * . , ? ;` (11) | 3.46 |
| Two-finger, One-handed, Quick | a space where allowed, else Auto | 14, 6 and 11 symbols when spaces are not allowed | 3.81, 2.58, 3.46 |

`SEPARATOR_PREFERENCE` goes. Shifted symbols are choices unless Keep Shift within reach is on, so ten-finger passwords
gain Shift presses; the measurement in §7 records how many.

## 3. The draw

- **Once per password, the same in every gap** (the user's decision, 2026-11-03): a separator that changed between
  words would be one more thing to remember at every gap, memory load the scorer charges for.
- Drawn with the engine's random source (`crypto.getRandomValues` through `randomInt`), before anything else about the
  password: in `fromSentence.ts`'s `fit`, at the start of each attempt.
- **Only when there is more than one choice.** With one, nothing is drawn, so the random sequence, and every seeded
  test's passwords, are unchanged for Space, None and a chosen symbol.
- Every Auto choice is one symbol, so it takes the same room and counts the same toward the symbol rule: planning
  (length windows, closing marks, the symbol rule) is the same whichever is drawn, and the compression ladders are
  shared between draws.

## 4. The bits

The draw adds `log2(n)` bits for `n` choices, once per password, 0 for one.

- **The plan** (`plan` in `generate.ts`): its bits are `log2(count) + log2(n)`, with a `separator` row in its
  breakdown (the strength panel and `tep g --explain` show it); `meetsTarget` uses the sum; Shortest cuts the windows
  where the count reaches `2^(target - log2(n))`. The package's `drawnBits` is the plan's bits, so it includes the
  draw.
- **A card's bits**, for every sentence: `scoreCold(password, hint).bits + log2(n)`. The draw is a fact of the
  session's rules, not something the password's text shows, so it is added outside `scoreCold`, after its text cap.
  Fitting's Shortest (compress to the fewest characters that still reach the target) counts it too.
- **The scores do not change.** Strength, Raw, Difficulty, Memorability and the zxcvbn reading are worked out from the
  password (and its hint), separator and all, and never learn how it came about. Strength reads a separator as one
  pick of 32 symbols, as it always has.

## 5. What each draw rules out

Each draw gets its own fitting context (`fit` builds one per choice):

- Closing marks never use the password's own separator (the edge trim would remove it), as today.
- Swaps never produce it (`usableMappings(mappings, req, separator)`). The swaps panel shows a swap as blocked by the
  separator only when Auto has one choice; with several, the swap is used on the passwords that drew another.
- Padding's `!` marks and the length tag's symbol are never the separator either.
- The warning that every enabled swap is ruled out is given only when that holds for every choice.

## 6. The scorer reads a symbol separator a swap could also make

With `#`, `$` and `@` now common separators, the aligner's in-place reading misreads them today:
`35#High#mops#water` reads `#H` as "high" shortened and swapped and drops the last two words, `T#wyse#kyds` charges a
swap for the initial, and `21$Fiery$akses$mash$scarv35` reads `$s` as "scarves" swapped. The 2026-11-03 fix still
applies to today's `score.ts` unchanged: a hint word whose match in place starts or ends on a symbol is also read
without it (past the run of symbols, or stopping short of it), and the reading kept finds the most hint words, then
reads the most letters and digits, then needs the fewest swaps, the match in place winning a tie (`@pples` is still
"apples" swapped). Still a function of the password and its hint.

## 7. Measured, and what the tests hold

After building, measured on seeded batches at the defaults and recorded in `docs/decisions.md`:

- the plan's bits and the cards' bits, before and after;
- Shift presses, difficulty, memorability and Strength per password, before and after;
- `MODE_MEASURES` rerun (`pnpm measure:modes`);
- Strength against the bits (`strengthFloor.test.ts`): the draw raises the bits and not Strength, so the share of
  cards whose Strength reads below their bits rises. The test's bounds are set from the measurement and the figures
  recorded under Scoring, never loosened without the numbers beside them.

## 8. Data and front ends

- `Suggestion` gains `separator` (this password's), `separatorOptions` (how many it was drawn from) and
  `separatorBits`. `SentenceResult`, `GenerateResult` and the engine's `Outcome` replace `separator` with `separators`,
  the choices. A session saved before this no longer validates and is generated again (it lives in sessionStorage).
- The card's "Fast to type" line says the password's own separator and, when drawn, from how many and the bits it adds.
- The form: Auto's hint and the note under the separator say what Auto draws from under these rules and what it adds;
  the presets' note says "separator set to Auto" without naming one symbol.
- `tep`: `--json` gives `separators` (the choices) in place of `separator`, and each suggestion its `separator`;
  `--explain` prints the plan's separator row and each password's separator line.
- The Fun page's prompts, the Scoring page and the bits figure's tooltip say the bits count the draw.
- My list is unchanged: an entry saves its configuration, never a separator.

## 9. Not in scope

- A separator drawn for each gap.
- A space among Auto's choices when symbols are allowed, and the other typing modes' "a space where allowed".
- How Strength reads a separator.
- Publishing the package (EP-4).
