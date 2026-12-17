---
state: draft
summary: >
  Ten phases to the configuration library: the foundation and golden master, then words, swaps (with the generic
  manager), the keyboard, grammar, presets, scoring and limits, the rules-text vocabulary, core and CLI messages, web
  text and documents, and the close. Each phase extracts, validates against the golden master and the full checks,
  cleans up and commits before the next begins.
spec: docs/specs/2026-12-17-configuration-library-design.md
---

# Plan: a configuration library, loaded at startup

**Milestone:** EP-M2.1

Implements `docs/specs/2026-12-17-configuration-library-design.md`. The work runs on the branch
`feature/ep-m2-1-configuration-library` in `.worktrees/catalog`, branched from `main` once this plan is merged.

## Every phase ends the same way

1. **Extract.** Move the phase's data into `src/catalog/`, in the order it appears today. Add it to the schema.
2. **Switch.** Every reader goes through `catalog()`, `derived()`, the swap manager or `msg()`. Exported names the
   package promises stay as aliases of the bundled catalogue (spec, decision 9).
3. **Validate.** Every check must pass:
   - `GOLDEN=1 pnpm vitest run src/golden.test.ts` reports no difference;
   - `pnpm typecheck`;
   - `pnpm test`;
   - `pnpm test:titles` (then commit the regenerated file);
   - `pnpm workspace:check`;
   - in phases 3, 5, 7 and 8, and in any other phase that changes what a page shows, `pnpm test:e2e`, the full suite
     on its one-off ports (14272, 14273).
4. **Clean up.**
   - Delete the moved constants, the helpers nothing uses now, and the comments describing data that is gone.
   - Rename test files whose subject moved.
   - Update the README beside the code and the feature files' `sources`.
   - Check, by grep, that no copy of the data is left in `src`.
5. **Commit** as `EP-M2.1 phase <n>: …`, with the attribution trailer. Then begin the next phase.

A phase that cannot finish green is stopped and reported, never carried into the next.

## Phase 0. Foundation

- **The golden master.**
  - Write `src/golden.test.ts` (spec §7). It is skipped unless `GOLDEN=1`, writes `.golden/master.json` when that
    file is missing and compares otherwise. `.golden/` goes in `.gitignore`.
  - Generate the master on this branch's first commit, before any data moves, and keep a copy in the session
    scratchpad.
- **The catalogue's skeleton:**
  - `src/catalog/schema.ts`, starting with the empty part schemas;
  - `src/catalog/load.ts`, with `loadCatalog` and `bundled()`;
  - `src/catalog/README.md`;
  - the three part folders, with a `language.json` holding `{ "locale": "en", "hooks": "en" }`.
- **`src/lib/catalog.ts`:**
  - `useCatalog`, `catalog()` and `derived(key, build)`;
  - a `catalog.test.ts` that installs a modified catalogue and checks that a derived table follows it.
- **Startup:**
  - `src/main.tsx` and `src/cli/bin.ts` call `useCatalog(bundled())` first.
  - `src/lib/index.ts` exports `loadCatalog`, `useCatalog` and `Catalog`.
  - A vitest `setupFiles` entry (`src/test.setup.ts`) installs the bundled catalogue.
  - A failed check:
    - in the web app, renders the error page (wire it through `App.tsx`'s boundary, with a unit test);
    - in `tep`, exits with code 4 (`cli/errors.ts`, with a `main.test.ts` case using a broken catalogue).
- **`src/boundaries.test.ts`:**
  - the catalogue imports only itself and `zod`;
  - `src/lib` may import `src/catalog`;
  - the browser bundle may hold `zod` from `src/catalog/schema.ts`;
  - no browser or Node globals in `src/catalog`.
- **Size:** record the size of `dist/`, `dist-cli/tep.mjs` and the package's `dist` in the commit message.

## Phase 1. Words and lexicons

- `languages/en/words.json`: the six lists from `words.ts` and `WORD_LENGTH_RANGE`. Keep each list as an array, in
  order.
- `languages/en/language.json` gains:
  - `smallWords` (`text.ts`);
  - `easeExcluded` (`ease.ts`);
  - `vowels` and `strengthVowels` (`strength.ts`'s `aeiouy`);
  - `vowelStandIns` (`@!|`);
  - `numberWords` and `scales` (`readings.ts`);
  - `ruleNumberWords`, `units` and `tens` (`ruleText.ts`);
  - `paddingSequences` (`fluff.ts`);
  - `memorableDigitSets` (`strength.ts`);
  - `alphabet`.
- `languages/en/common-passwords.json`: `{ source, passwords: [...] }`. `scripts/commonPasswords.mjs` writes it in
  place of `commonPasswords.ts`. `common.ts` builds its ranks through `derived`.
- Readers: `grammar.ts` (pools), `ease.ts` (`ALL_WORDS`, through `derived`), `fluff.ts`, `strength.ts`,
  `readings.ts`, `ruleText.ts`, `common.ts`, `src/prompts/specPrompt.ts`, `ScoringPage.tsx`.
- Clean up:
  - `words.ts` goes; its header (how the lists were curated) moves to `src/catalog/README.md`;
  - `commonPasswords.ts` goes;
  - `words.test.ts` becomes `src/catalog/words.test.ts`, checking the JSON.

## Phase 2. Swaps

- `languages/en/swaps.json`:
  - the swap sets `symbol`, `digit` and `spelling` (from `BUILT_IN_MAPPINGS`);
  - `ease` (from `EASE_RULES`, written in the rule notation with positions: `^` for end-only, `!eiyhk` for the
    `c>k` rule);
  - the kinds' label ids (`MAPPING_KIND_LABELS`, as plain strings until phase 7 makes them messages);
  - `tagSymbols` (`fromSentence.ts`'s `TAG_SYMBOLS`);
  - `endPreference` (`generate.ts`).
- `src/lib/swaps.ts`, the manager (spec §5.2):
  - parse the notation with positions (extend `pairsOf` in `text.ts`, or move it here);
  - `swapSets`, `rulesOf`, `builtInMappings`;
  - `applySettings`, the merge of today's `mappingSettings.ts`;
  - `checkCustom`, today's `validateMapping`;
  - `key`.
- Readers:
  - `twists.ts` keeps drawing and counting;
  - `ease.ts` reads the `ease` set through the manager;
  - `score.ts`, `engine.ts`, `pipeline.ts`, `fromSentence.ts`, `config/check.ts`, `config/resolve.ts`,
    `configStore.ts`, `sessionStore.ts`, `TwistsPanel.tsx`, `ScoringPage.tsx` and `specPrompt.ts` reach swaps only
    through the manager.
  - Extend `boundaries.test.ts`: only `swaps.ts` imports the swap data.
- Tests:
  - `twists.test.ts`, `ease.test.ts` and `mappingSettings.test.ts` keep their assertions;
  - `mappingSettings.test.ts` becomes `swaps.test.ts`, with new cases for positions, the merge, and a catalogue
    with an extra set.
- Clean up: `mappingSettings.ts` goes (re-export from `swaps.ts` where the package promised names).

## Phase 3. Keyboard

- `layouts/us-qwerty/layout.json`:
  - the rows with their stagger;
  - the finger map;
  - the space key;
  - the shift keys;
  - the home keys (`f`, `j`);
  - `pinkyHome`, `pinkyReach` and `oneHandShiftReach`;
  - the off-model press.
- `layouts/us-qwerty/typing.json`:
  - `cost`;
  - the time models;
  - `classSizes`;
  - `allSymbols`;
  - the default allowed symbols;
  - the row names (plain strings until phase 7).
- `keyboard.ts` builds the key table through `derived`. `KEYBOARD_ROWS`, `PINKY_STRETCH_SYMBOLS` and the far-shift
  sets become derived too.
- `grammar.ts`'s `ROLL_ROWS` and `strength.ts`'s `WALK_LINES` are derived from the layout. The alphabet line comes
  from `language.json`. A test checks that the derived rows equal today's literal rows.
- Readers: `difficulty.ts`, `ease.ts`, `explain.ts`, `sitePresets.ts`, `validation.ts`, `generate.ts`
  (`autoSymbols`), `RequirementsForm.tsx`, `SuggestionCard.tsx` (keyboard map), `ScoringPage.tsx`, `specPrompt.ts`,
  `cli/constraints.ts`.
- Full e2e: the keyboard map and the requirements form draw from the layout.

## Phase 4. Grammar

- `languages/en/grammar.json`:
  - `clauses`;
  - `phraseStarts`;
  - `slotPriorities` (small slots, initial, shorthand);
  - `pools` (slot to word list, and the joiner `and`);
  - `numberRange` and `numberPlacements`;
  - `minPool` and `maxDigits`;
  - `slotLabels` (plain strings until phase 7).
- `shared/presets.json`: `comfortShares`.
- `src/lib/language.ts`: the hooks object (spec §5.6), `en` only. It holds the two-letter shape, using the vowel set.
  `normalizeSentence` and `dropVowels` read the alphabet and the vowels.
- `grammar.ts`'s `templates()`, `SHAPES`, the pools and `MADE_UP_NOUNS` are all built through `derived`.
- Clean up: `grammar.ts` keeps only the code. `POOL_SLOTS` (`score.ts`) comes from the grammar.

## Phase 5. Presets, scoring and limits

- **Stable ids first, in a commit of their own.**
  - Every strength preset, site preset, typing mode, app mode, comfort, separator, sort, shrink and length-tag
    choice gets `id` (today's slug) and `aliases`.
  - `config/fields.ts` names values by `id`. `slugOf` goes.
  - `fields.names.test.ts` pins that every id equals the slug it replaced.
  - The golden master must not move.
- `shared/presets.json`:
  - `requirementFields` (defaults, with label ids);
  - `strengthPresets`, `sitePresets` and `typingModes`;
  - `modeProfiles` (values, and `unused` reasons as ids);
  - `choices`;
  - `defaultSentenceOptions`;
  - `sortOrders`;
  - `cli`: the counts, the wizard's question order and probe values, and the example values.
- `shared/scoring.json`:
  - `levels`, `criteria` and `rubrics`;
  - `memorability`;
  - the strength and memorability bands;
  - the strength words (ids);
  - `attackScenarios`;
  - the zxcvbn bands and levels;
  - `strength`: bits per letter, digit and symbol choices, walk choices, minimum walk lengths;
  - `planProblemFields`.
- `shared/measures.json`: `MODE_MEASURES`. `pnpm measure:modes` writes it in place of printing a block to paste.
- `shared/limits.json`: the limits and budgets of spec §5.7.
- Readers: about 30 files across core, CLI, web and prompts. `DEFAULT_REQUIREMENTS`, `FIELD_LABELS`, `PROFILE_LABELS`
  and the config field table are built through `derived`.
- Labels and hints in these files stay English strings in the JSON until phase 7, which turns them into message
  ids.
- Full e2e.

## Phase 6. Rules-text vocabulary

- `languages/en/rule-text.json`:
  - the abbreviations;
  - `listCue`;
  - the length patterns (regex sources with flags);
  - `kinds` (mention patterns per kind);
  - `cues` (the polarity lexicon);
  - filler, count tail, split, edge, except and choice patterns;
  - `usualKinds`, `saidOrder` and `cheapest`;
  - `onlyAlnum`.
- The schema checks that every regex source compiles.
- `ruleText.ts` compiles them once per catalogue through `derived`. Its control flow stays, as the `en` hook's rules
  reader.
- `ruleText.test.ts` and `adversarial.test.ts` pin it. Run the adversarial sweep with its timings: compiling from
  sources must not slow it.

## Phase 7. Core and CLI messages

- **The formatter.**
  - `src/lib/messages.ts`: `msg`, `plain` and `has`, with the subset of spec §5.5.
  - `messages.test.ts` covers placeholders, plurals, numbers, lists and tags.
- **The language words.**
  - `language.json` gains the list words, the article rule and the plural rule.
  - `text.ts`'s `plural`, `wordList`, `andList`, `capitalise`, `lowerFirst` and `numberWord` read them. Their
    callers move to `{n, plural}` and `{list, list}` as their messages move.
- **Then file by file.** Each file is moved, validated against the golden master, then the next one:
  - `validation.ts`, `generate.ts`, `fromSentence.ts`, `fluff.ts`, `explain.ts`, `readings.ts`, `choices.ts`,
    `sitePresets.ts`, `modeProfiles.ts`, `difficulty.ts`, `fitFixes.ts`, `consistency.ts`, `text.ts`, `common.ts`,
    `typingTest.ts`, `swaps.ts`, `ruleText.ts`, `engine.ts`, `lengthModel.ts`, `zxcvbnEntry.ts`, `index.ts`,
    `devStats.ts`, `zxcvbnReading.ts`;
  - then `config/fields.ts`, `config/check.ts`, `config/json.ts`, `config/resolve.ts` and `config/yaml.ts`;
  - then `cli/help.ts`, `cli/fields.ts`, `cli/errors.ts`, `cli/messages.ts`, `cli/wizard.ts`, `cli/constraints.ts`,
    `cli/flags.ts`, `cli/output.ts`, `cli/config.ts`, `cli/resolve.ts`, `cli/generate.ts`, `cli/uninstall.ts`,
    `cli/clipboard.ts`, `cli/clipboardTools.ts` and `cli/main.ts`.
- The labels left as strings in phases 2 to 5 become message ids here.
- The regex surgery on labels goes, replaced by messages of their own.
- Full e2e: the CLI project pins the help and the errors.

## Phase 8. Web text and documents

- `src/components/Message.tsx` renders a message's tags as elements, with a unit test.
- File by file, each validated as in phase 7:
  - `App.tsx`;
  - `ScoringPage.tsx`: each paragraph a message; the tables' structure stays in the component;
  - `FunPage.tsx`, `SuggestionCard.tsx`, `RequirementsForm.tsx`, `SiteRules.tsx`, `Sentence.tsx`,
    `StrengthPanel.tsx`, `SelectedList.tsx`, `TwistsPanel.tsx`, `TypingTest.tsx`, `ApplyBar.tsx` and `controls.tsx`;
  - `src/state/*` (notes, `UNFINISHED`);
  - `frameGuard.ts`.
  
  `frameGuard.ts` runs before the app mounts, so it reads `bundled()` directly.
- Then `src/prompts/specPrompt.ts` and `cliPrompt.ts`: each section's prose becomes a message. The tables built from
  live constants stay code. `SHARED_CORE` and `CLI_FILES` become `prompts.json` rows.
- Full e2e, and the phone project.

## Phase 9. Close

- **The prose scan** (spec §9). `src/catalog/coverage.test.ts` fails when a string literal or JSX text of two or
  more words sits outside `src/catalog`, apart from its allow-list.
- **The documents** of spec §8:
  - `src/catalog/README.md`;
  - `src/lib/README.md`;
  - `docs/decisions.md` ("The configuration library");
  - `docs/algorithm-flow.md`;
  - `packages/core/README.md`;
  - `docs/ARCHITECTURE.md`;
  - the feature files' `sources`.
- **Size:** the build sizes again, compared with phase 0's, in the commit message.
- **Delete:**
  - `src/golden.test.ts` and `.golden/`;
  - this plan and its spec, and their review files (`docs/reviews/docs/specs/…`, `docs/reviews/docs/plans/…`).
- **The roadmap:** EP-M2.1 moves to Completed with `docs/decisions.md`. Remove the EP-M2 milestone, since it has no
  open phase left.
- **The full checks once more:**
  - `pnpm typecheck`, `pnpm test`, `pnpm test:e2e`;
  - `pnpm workspace:check`;
  - `pnpm build`, `pnpm build:cli` and `pnpm build:package`, with `package.test.ts`.
- **Merge** into `main` when the user asks.
