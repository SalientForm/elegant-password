---
state: draft
summary: >
  Four steps: the scorer reads a symbol separator a swap could also make; Auto draws a separator for each password
  and the bits count it; the front ends say so; the measurements and the documentation.
spec: docs/specs/2026-12-10-random-auto-separator-design.md
---

# Plan: Auto draws a random separator

**Milestone:** EP-M1.2

Implements `docs/specs/2026-12-10-random-auto-separator-design.md`. Each step ends green on `pnpm typecheck` and
`pnpm test` (with `pnpm test:titles` rerun); S3 and S4 also on `pnpm test:e2e` and `pnpm workspace:check`.

## S1 The scorer reads a symbol separator a swap could also make

- Apply the 2026-11-03 aligner change (`69454b5`) to `src/lib/score.ts` with its test in `score.test.ts`.

## S2 Auto draws, and the bits count the draw

- `generate.ts`: `separatorsFor(req)`, `separatorBits(choices)`; `resolveSeparator`, `automaticSeparator` and
  `SEPARATOR_PREFERENCE` go. `planContext` plans with the first choice; `candidateFor` adds the `separator` breakdown
  row and the draw's bits; `narrowed` aims at the target less the draw.
- `fromSentence.ts`: one context per choice sharing the ladder cache; each attempt draws (only with more than one);
  `scored` adds the separator fields and the draw's bits; Shortest's check counts the draw; padding's `!` and the
  length tag avoid the separator; the swaps warning only when every choice rules every swap out.
- `Suggestion`, `SentenceResult`, `GenerateResult`, `Outcome`: the fields of spec §8. `sessionStore.ts` validates
  them.
- Tests: `separatorsFor` per rule set (replacing the `automaticSeparator` cases), the draw's spread and its bits on the
  plan and the cards, one choice drawing nothing (seeded passwords unchanged), per-draw exclusions (closing marks,
  swaps, `!`, the tag). Existing tests that assumed `;` under the defaults pin `separator: ';'` where they test
  something else, or are rewritten to the draw.

## S3 The front ends say so

- `choices.ts`: Auto's hint and `separatorNote`; `explain.ts`: `separatorPhrase(sep, options)` and `typingLines`
  reading the suggestion's own separator; the card, `App.tsx`'s card context, `TwistsPanel`'s separator in use,
  `RequirementsForm`'s placeholder, `sitePresets.ts`'s note, `config/fields.ts`'s example, the bits tooltip, the
  Scoring page.
- `tep`: `output.ts` (`separators` and each suggestion's `separator` in JSON; the explain lines), `messages.ts`.
- The prompts (`specPrompt.ts`, `cliPrompt.ts`) and their tests.
- e2e: any check that assumed `;`.

## S4 Measurements and documentation

- Measure spec §7 and set `strengthFloor.test.ts`'s bounds from it; rerun `pnpm measure:modes` into
  `MODE_MEASURES`.
- `docs/decisions.md`: the separator decisions (Generation), the aligner (Scoring), the Strength-against-bits figures.
  `docs/algorithm-flow.md`'s separator rows and diagrams; `src/lib/README.md`; `docs/cli/20-generate.md` (JSON);
  the feature and Platform Docs pages that describe Auto.
- `docs/TODO.md`: EP-1 goes (done with this). `docs/ROADMAP.md`: EP-M1.2 to Completed. Delete this plan and its spec
  with their reviews.
