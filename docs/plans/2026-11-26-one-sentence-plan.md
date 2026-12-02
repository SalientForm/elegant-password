---
state: draft
summary: >
  Seven steps to one sentence box: one check for every configuration, one engine entry, drawn sentences fitted when
  they do not fit, the drawing options on the user's own sentence, the web app's one box, tep and the package, and the
  documentation.
spec: docs/specs/2026-11-26-one-sentence-design.md
evidence: Branch feature/core-package (2026-11-27), S1 built; S5's web app box built early (2026-11-30); S2-S4 built as one engine (2026-12-01).
---

# Plan: one sentence, one box, one set of options

Implements `docs/specs/2026-11-26-one-sentence-design.md`. Ordered with
the core package plan (`docs/plans/2026-11-18-core-package-plan.md`) by
the spec's decision 4: S1 goes on the core package's branch before its
P5; S2 to S6 come after P5 and before P6; S7 comes with P8. Each step ends
green on `pnpm typecheck` and `pnpm test`; S5 and S7 also on
`pnpm test:e2e`. Until S5 the web app keeps its two tabs, mapped onto the
one entry.

## S1 One check (spec §6)

On `feature/core-package`, so the package ships with it. Built on
2026-11-27.

- `src/lib/consistency.ts`: `configProblems(req)` is the gate, what
  `ruleProblems` finds, which holds whatever the sentence.
  `drawProblems(req)` is what stops a sentence being drawn: the rules,
  then `planProblem`. `problemsOf` is gone. `warningsOf` is the target
  warning, for a sentence that can be drawn.
- The package: `resolveConfig` refuses on `configProblems`, and warns on
  `drawProblems`, on the keys it names ("No sentence can be drawn for
  these rules; generate still makes passwords from a sentence it is
  given."). `generate` with no sentence returns the planner's problem as
  its own, as before; with a sentence it fits it.
- `tep g` (`src/cli/generate.ts`): `configProblems` with or without
  `--sentence`; without it, `drawProblems` fails with its own error
  (`drawingError`, `src/cli/report.ts`: "tep cannot draw a sentence for
  these settings"), no longer "these settings contradict each other".
  The Fun page's CLI prompt and the rebuild prompt describe the two.
- The wizard keeps `drawProblems` until S3: until then Generate cannot
  draw for such an answer, so the wizard could not show its sample.
- Tests: `consistency.test.ts` (each planning problem passes
  `configProblems`), `api.test.ts` (rules of 4 to 6 characters resolve
  with the warning on `rules.min-length` and `rules.max-length`, cannot
  draw, and fit a sentence given), `src/cli/generate.test.ts` (the
  drawing error, and the same rules with `--sentence`).

## S2-S4 One engine (spec §5, decision 5)

Built on 2026-12-01, after S5, at the user's direction: in place of S2's
one entry over two engines, S3's fitting of a drawn sentence only when it
does not fit, and S4's copy of the drawing options into fitting, there is
one engine. Drawing supplies a sentence; fitting makes every password.

- `src/lib/engine.ts`: `GenerateInputs` is `{ req, sentenceOptions,
  mappings, sentence: GeneratedSentence | string | null }`; `Mode` and
  `MODES` go, and `Outcome.source` is `SentenceKind`, `'drawn' | 'own'`.
  `inputsKey` keys on the sentence and the fitting options, always.
  `generate(req, { sentence?, sentenceOptions?, mappings?, rng? })` moved
  here from `generate.ts` (it needs both halves, and the two files may not
  import each other): it draws when there is no sentence, then fits with
  `fitDrawn`, drawing again (up to `MAX_SENTENCE_DRAWS`) when fitting a
  new draw fails. A kept sentence the tool could not have drawn is still
  refused.
- `src/lib/generate.ts` is the drawing half: `drawSentence` (the plan, a
  variant in proportion to its count, words uniformly within its window,
  a whole word for each planned initial or two-letter word) and
  `keptPlan` (a kept sentence's plan for the strength panel, while its
  shape fits the rules). No plan fits: the nearest is drawn (the letter
  and symbol counts dropped, then the shortest sentence at any length),
  with `NEAREST_WARNING`. `fittedShortfallWarning` says when the fitted
  passwords fall below a target the plan reaches. The password building
  (`generateOnce`, `keptSentence`, `render`, `capitalWord`,
  `DRAWS_PER_CARD`) is gone.
- `src/lib/fromSentence.ts` is the one engine: `fromSentence` (a typed
  sentence) and `fitDrawn` (a drawn one, its words and parts of speech as
  drawn, made-up nouns in capitals kept). New steps, for every sentence:
  1a, once per batch, a leading number and made-up nouns from the noun
  list (both in the hint, a warning when too few nouns); two-letter words
  after the random initials, backed off before them; Shortest, a binary
  search down the ladder on the cold-scored figure, with a compress-toward
  length winning. The opening capital goes on the first word (it was a
  random word for a typed sentence), as drawing did. The warnings drawing
  gave (swaps unusable, no separator, no word in Shift's reach, a closing
  mark out of comfort) are fitting's now; its messages say "your
  sentence" or "the sentence" by kind.
- `src/lib/pipeline.ts`: `GenerationSettings` is `{ req, sentence,
  sentenceOptions, mappingSettings }`, `sentence` the user's own or blank;
  `inputsFor` passes it, or the drawn sentence.
- Callers: the web app's provider passes the box (`editedSentence ?? ''`);
  `tep g` makes `drawProblems` a warning (`drawingWarning`, the rules,
  their sources and the fixes) and still makes passwords; its JSON keeps
  `mode: generated | sentence`; the package's `resolveConfig` warns "No
  sentence the tool draws fits these rules exactly, so generate draws the
  nearest one and fits it." The wizard still offers only answers a
  sentence can be drawn to fit.
- Tests: `engine.test.ts` (one entry, the nearest, the fitting options on a
  drawn sentence, the key), `fromSentence.test.ts` ("the drawing options
  on any sentence"; its other tests run without the leading number),
  `generate.test.ts` (fits with words kept whole, so it tests what is
  drawn; a kept sentence fitted to rules it was not drawn for; the audit's
  rules now fitted), `generate.modes.test.ts` (Shortest compresses a kept
  sentence), the provider's error and nearest tests, `tep`'s contradiction
  tests.

## S5 The web app: one box (spec §3, §7)

Built early, on 2026-11-30, at the user's request, before the one engine.
What was built, and how it differs from the list below:

- The box is labelled by a pill, **Generated** or **Custom** (the user's
  words, in place of the spec's "drawn" and "the user's"), from the draft:
  Custom the moment the text differs from the drawn words, spacing aside.
- The button beside the box is **Generate sentence**, with a die icon of
  its own so it is not mistaken for Refresh; its title says when it
  replaces a custom sentence.
- The fitting options are the Options column's **Fitting the sentence**
  card (`FittingOptions`), after the Requirement options, in force for
  every sentence since the one engine.
- A new typing mode keeps a custom sentence and draws a new generated one
  behind it; before, it dropped an edit.
- Swaps are disabled for a custom sentence only, as Custom Sentence did.
- The two strength panels stay, chosen by the outcome's plan: the draw's
  exact count (which now says a card's figure can be lower) or the
  estimate for the user's own.
- `MODE_KEY` is read once (`takeLegacyMode`) to carry a session over and
  removed; the session's `sentence` is read, never written.

- `src/App.tsx`: the Source text card holds the box with Copy and New
  sentence; `MODE_TABS`, the tabs and their panels go. Refresh draws
  first when the box is empty. "About this sentence" is rewritten for one
  box.
- `src/components/SentenceMode.tsx`: `GeneratedSentenceField` becomes the
  box; `SentenceInput`'s options become `FittingPanel` in the Options
  column after Style, under "These act whenever a sentence does not fit
  as it is: one you typed or edited, or a drawn one the rules have
  changed under." With Compress toward N set, Shortest shows as
  overridden (`RequirementsForm.tsx`).
- One strength panel: exact for a drawn sentence
  (`StrengthPanel.tsx`) and estimated for the user's (`SentenceStrength`
  folded in), its heading saying which. The swaps panel disables the
  swaps the sentence cannot use for any sentence in the box.
- `src/state/PasswordsProvider.tsx`: the draft holds `sentence` (the box's
  text) and `drawn`; the sentence passed to the engine is `drawn` while
  the text is its words, and the text otherwise. `setMode`,
  `setEditedSentence` and `setSentence` become one `setSentence`;
  `newSentence` draws into the box. `src/state/sessionStore.ts` reads a
  session saved before once: the open tab's sentence goes in the box, and
  the open-tab key goes.
- `src/prompts/specPrompt.ts` describes one box.
- Tests: `App.test.tsx`, `App.renders.test.tsx`,
  `PasswordsProvider.test.tsx`, `SentenceMode.test.tsx`, the session
  store's reading of an old session, and the e2e smoke (draw, edit, type,
  clear and submit).

## S6 `tep` and the package (spec §8)

- `src/lib/config/fields.ts`: the `sentence` fields' descriptions say
  they act whenever a sentence does not fit as it is, drawn included; the
  comment naming "Custom Sentence" goes. `tep config`'s comments and the
  package's `FIELDS` follow from it.
- The package: a `DrawnSentence` the rules no longer fit comes back fitted
  without `bits`, and the outcome carries no `sentence` for it; the
  `generate` docs say so. `packages/core/README.md` (from P5) follows.
- `tep g`: help and messages lose the two-mode wording ("your sentence
  cannot be made to fit" stays for a fitting failure, whichever sentence).
- Tests: `api.test.ts`, `src/cli/resolve.test.ts`, `tep`'s help and
  message tests, `src/lib/testTitles.json` regenerated.

## S7 Documentation (spec §9)

With the core package plan's P8.

- README: the sentence card and the Fitting card, and that every option
  works on every sentence.
- `docs/algorithm-flow.md`: one entry, the fitted drawn sentence, the
  drawing options on the user's sentence.
- `docs/decisions.md`: one sentence box and the four decisions of the
  spec's §11, with the date.
- `TODO.md`: "One sentence mode" goes.
- The spec, this plan and their reviews are deleted.
