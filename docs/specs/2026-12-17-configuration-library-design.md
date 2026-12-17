---
state: under-review
summary: >
  All configuration data leaves the app's code for a configuration library of its own (src/catalog): word lists,
  swaps, the keyboard layout, grammar, presets, scoring tables, limits, the rules-text vocabulary and every block of
  user-facing text. It is JSON, checked by a schema and loaded at startup by each front end; the core reads it
  through one accessor. Swaps of every kind are managed by one generic model. English stays the one language and
  every output stays byte for byte the same. This prepares for other languages (EP-29) without adding one.
---

# A configuration library, loaded at startup

**Milestone:** EP-M2.1

Status: **decisions taken**, 2026-12-17. The user asked for it on 2026-12-17. The plan is
`docs/plans/2026-12-17-configuration-library-plan.md`.

The user's words: "update the app to have all configuration separated, this is in part preparation to easily support
different languages. implement generic management of things like swaps, and load configuration at startup. extract
the configuration data from the main app, placing it in a config library." Configuration means "blocks of texts,
presets, swap and word configuration and any other identifiable configuration". The work goes one phase at a time:
extract, validate and clean up, then move on.

## 1. Goal

- Every piece of in-line data lives in one library, not in the code that uses it:
  - word lists and the words the engine treats specially;
  - swaps;
  - the keyboard;
  - the sentence grammar;
  - presets and profiles;
  - scoring tables;
  - limits;
  - the rules-text vocabulary;
  - every message, label and block of prose.
- The library is plain data with a schema. A second language would be a second folder of the same files, not a code
  change wherever English is assumed.
- The front ends load it at startup. The core never reaches for it on its own.
- Swaps of every kind (built-in, ease spellings, the user's own) go through one generic model and one manager.
- **Nothing a user sees changes.** The English catalogue reproduces every password, score, message, help text,
  prompt document and page byte for byte. Seeded outputs are compared with a golden master at every phase.

## 2. Not in scope

- A second language, a language picker, a `--language` flag, or a keyboard-layout choice. EP-29 stays in the TODO
  list for those.
- Loading over the network. The app is client-only and its CSP allows no fetches it does not need, so the catalogue
  is bundled.
- Generated build artefacts that are not configuration. `src/lib/testTitles.json` and `src/lib/devStats.json` are
  written by scripts and stay where they are. The common-passwords list is configuration and does move (phase 1).
- Algorithms. Code that decides (fitting, scoring, the typing model, the rules-text parser's control flow) stays code.
  Where English is assumed inside an algorithm, the assumption becomes data (a vowel set, an alphabet, an article
  rule) when data can carry it. When it cannot, it becomes a named language hook (§5.6).
- Implementation tuning that is not configuration: cache sizes, and memo and LRU limits.

## 3. Decisions

1. **The library is `src/catalog/`, called the catalogue.** The name "config" is taken: it already means the user's
   configuration, `tep.yml` and its JSON form in `src/lib/config/`, which says *which* preset or swap a user chose.
   The catalogue says what the presets and swaps *are*. User configs keep referring into it by id.
   - It is a leaf. It imports nothing from the app.
   - It holds data files, their schema (zod), its types and its loader. It can become a package of its own later
     without moving.
2. **JSON, checked at load.** Every file is JSON, imported statically (`resolveJsonModule` is already on), so Vite,
   tsdown, vitest and the package build all inline it.
   - `loadCatalog(parts)` checks the parts against the schema and returns a frozen `Catalog`.
   - A file that fails the check stops startup with the file and the path of the problem.
   - JSON, not YAML, because the browser bundle may not carry the YAML parser (`src/boundaries.test.ts`).
3. **Loaded at startup, read through one accessor.**
   - Each entry point loads the catalogue before anything else and installs it with `useCatalog(catalog)` in
     `src/lib/catalog.ts`:
     - the web app's `src/main.tsx`;
     - `tep`'s `src/cli/bin.ts`;
     - the package's `src/lib/index.ts`;
     - a vitest setup file for the tests.
   - The core reads only through `catalog()`.
   - So the core still takes no data from outside itself unasked: the front end decides what is loaded.
   - `catalog()` falls back to the bundled English catalogue when nothing was installed, so a package caller who
     imports one function still works.
4. **Derived tables follow the catalogue.** Tables built from the data are memoised on the catalogue object, so
   installing another catalogue rebuilds them. Today they are module-level `const`s computed at import time, before any
   startup code can run. Examples: `KEYS`, `KEY_ROLLS`, `MADE_UP_NOUNS`, `SHAPES`, the pools, the ease table, the
   common-password ranks, `DEFAULT_REQUIREMENTS`, `FIELD_LABELS`, the config field table.
5. **Stable ids, never labels.** Every preset, typing mode, choice, swap kind and swap set gets an explicit `id` in
   the catalogue. That id is the name a config file uses.
   - Today those names are made from the English label with `slugOf(label)`: "Short max (16)" becomes `short-max-16`.
     A translated label would rename them.
   - Each `id` is set to today's slug, and the aliases (`keep`, `master`, `minimal-quick`) stay, so every existing
     config still reads.
   - `slugOf` is removed.
   - The config format's version does not change: no key is added, removed or renamed (`docs/decisions.md`,
     "Config files").
6. **One generic model for swaps** (§5.2). Built-in symbol swaps, number swaps, misspellings, the ease spellings and
   the user's own swaps are all *swap sets*: an id, a kind, a label id and rules in today's `from>to` notation, each
   rule with an optional position (anywhere, word end, not before letters). One manager in `src/lib/swaps.ts` lists,
   finds, enables, disables, checks and merges them. The `swaps.off` keys in user configs (`a>@`) stay valid.
7. **Messages by id, in a small ICU subset** (§5.5). Every user-facing string is a message in the catalogue,
   addressed by a dotted id (`core.validation.tooLong`), with `{name}` placeholders, `{n, plural, one {…} other {…}}`
   and, for the web, `<code>`, `<strong>`, `<em>` and `<a>` tags. A formatter in the core fills it in. A React
   component in `src/components/` renders the tags. The English helpers that build sentences (`plural`, `wordList`,
   `capitalise`, the a/an rule, number formatting) take their words from the catalogue's language section.
8. **Shared and per-language parts.** `src/catalog/` has three kinds of folder:
   - `shared/`: data that is the same in every language, such as presets' values, scoring tables, limits and measures;
   - `layouts/<id>/`: a keyboard layout, today `us-qwerty`;
   - `languages/<code>/`: words, grammar, swaps, the rules-text vocabulary and messages, today `en`.
   
   A catalogue is one of each: `{ shared, layout, language }`. The bundled one is `{ shared, us-qwerty, en }`.
9. **The package's API does not change.** Exported constants (`BUILT_IN_MAPPINGS`, `SITE_PRESETS`, `TYPING_MODES`,
   `STRENGTH_PRESETS`, the limits, …) stay exported with the same values, now read from the bundled catalogue.
   `loadCatalog`, `useCatalog` and the `Catalog` type are added to the package's one entry, with a note in
   `packages/core/README.md` that the constants describe the bundled catalogue.
10. **One phase at a time, behaviour pinned.**
    - The work is done in the phases of §6.
    - Each phase ends with:
      - the golden master unchanged (§7);
      - `pnpm typecheck`, `pnpm test` and `pnpm workspace:check` green;
      - for any phase that touches web text or layout, the full e2e suite green;
      - its cleanup done.
    - Then the next phase begins.

## 4. The catalogue's shape

```
src/catalog/
  README.md              what is here, how to add a language or a layout
  schema.ts              zod schemas, one per file kind; the Catalog type
  load.ts                loadCatalog(parts) -> Catalog; bundled() -> the English catalogue
  shared/
    limits.json          MAX_*, budgets, ranges (§5.7)
    presets.json         strength presets, site presets, typing modes, mode profiles, choices, defaults
    scoring.json         criteria, rubrics, levels, memorability weights, bands, attack scenarios, zxcvbn bands
    measures.json        the measured mode snapshot (pnpm measure:modes writes it, no longer pasted)
  layouts/us-qwerty/
    layout.json          rows (base and shifted), stagger, finger map, space, shift keys, home keys, reach
    typing.json          transition costs, typing-time models, row names' message ids
  languages/en/
    language.json        locale, alphabet, vowels, small words, articles, list words, number words, plural rule
    words.json           adjectives, nouns, verbs, adverbs, endings, prepositions, word-length range
    grammar.json         clauses, phrase starts, slot labels' message ids, slot priorities, the joiner, number placements
    swaps.json           swap sets: symbol, digit, spelling, ease (anywhere, end-only, c>k), ease exclusions, tag symbols
    common-passwords.json  the 10,000 most common passwords (scripts/commonPasswords.mjs writes it), with its source
    rule-text.json       the rules-text parser's vocabulary (cues, kind words, length patterns as regex sources)
    messages/
      core.json          validation, fitting, padding, explanations, readings, choices, presets' notes and hints
      config.json        the config fields' descriptions and value errors, the schema's messages
      cli.json           help, flags, errors, the wizard's questions, output framing
      web.json           every page and component's text
      scoring-page.json  the Scoring page's prose
      prompts.json       the two prompt documents (the rebuild prompt and the CLI prompt)
```

The schema types every file. `Catalog` is `{ shared, layout, language }`, with each part readonly.

## 5. Design

### 5.1 Loading and access

- `src/catalog/load.ts`:
  - `loadCatalog({ shared, layout, language })` parses each part with its schema.
  - It then checks the parts against each other:
    - every message id the data names exists;
    - every preset's typing mode exists;
    - every swap's characters are on the layout;
    - every word is spelled in the language's alphabet.
  - It freezes and returns the result.
  - `bundled()` returns the English catalogue, built once.
- `src/lib/catalog.ts`: `useCatalog(c)`, `catalog()`, and `derived(key, build)`, which memoises a derived table
  per catalogue in a `WeakMap`.
- Startup:
  - `src/main.tsx` calls `useCatalog(bundled())` before rendering.
  - `src/cli/bin.ts` does the same before `main`, and the tests' `main` runs under the vitest setup file.
  - A check failure:
    - in the browser, renders the error page (`src/App.tsx`'s boundary) with the problem;
    - in `tep`, exits with code 4 (configuration).
- Boundaries (`src/boundaries.test.ts`), updated in phase 0:
  - `src/catalog` imports only itself and `zod`;
  - `src/lib` may import `src/catalog`;
  - the browser bundle may take `zod` in `src/catalog/schema.ts` as well as `config/check.ts`;
  - nothing in `src/catalog` names a browser or Node global.

### 5.2 Generic swaps

A swap set:

```json
{ "id": "symbol", "kind": "symbol", "label": "swaps.kind.symbol",
  "rules": "a>@ at>@ and>& l>! i>! s>$ c>( h># t>+ x>* i>| ll>!!" }
```

- `rules` keeps today's notation. A rule may carry a position:
  - `^`: word end only;
  - `!x`: not before any of the letters `x`.

  The ease rules use both: `c>k!eiyhk`, and the end-only spellings. This is the one notation for every set.
- `src/lib/swaps.ts` is the manager:
  - `swapSets()`, `rulesOf(setId)`, `builtInMappings()`;
  - `applySettings(settings)`, which applies the user's `swaps.off` and custom swaps;
  - `checkCustom(from, to)`, today's `validateMapping`, which takes its messages from the catalogue;
  - `key(rule)`.
- Twists, ease spellings, cold scoring, the swaps panel, the config check and the CLI all reach swaps only through
  this manager.
- `twists.ts` keeps the counting and drawing of twists. `ease.ts` keeps ease scoring. `mappingSettings.ts` folds into
  the manager.
- A swap set's order is the rules' order. Seeded draws depend on it, so it is kept exactly.

### 5.3 The keyboard

- `layout.json` holds:
  - the rows (base and shifted strings) and the stagger offsets;
  - the finger map and the space key;
  - the shift keys and home keys;
  - the pinky home and reach;
  - the one-hand shift reach.
- `keyboard.ts` builds the key table from it, through `derived`.
- `ROLL_ROWS` (`grammar.ts`) and `WALK_LINES` (`strength.ts`) repeat the same QWERTY rows. They become derived from
  the layout: halves of rows for key rolls, whole rows for walks.
- The alphabet line in `WALK_LINES` is language data and comes from `language.json`.
- `typing.json` holds:
  - the transition costs (`COST`);
  - the typing-time models (`SECONDS`, `TWO_FINGER_SECONDS`, `ONE_HAND_SECONDS`);
  - the class sizes;
  - `ALL_SYMBOLS`.

### 5.4 Words and grammar

- `words.json` holds the six lists in today's order. Seeded draws index into them.
- `language.json` holds:
  - the small words;
  - the ease exclusions;
  - the vowels (`aeiou`, and `aeiouy` for strength);
  - the alphabet and the normalising rule (letters and digits kept);
  - the number words (readings and rules text);
  - the scale words;
  - the padding sequences;
  - the memorable digit sets;
  - the joiner word `and`.
- `grammar.json` holds:
  - the clauses;
  - the phrase starts;
  - the slot priorities;
  - the number range and placements;
  - the slot labels, as message ids.
- `grammar.ts`, `text.ts`, `ease.ts`, `fluff.ts`, `strength.ts` and `readings.ts` read them through `catalog()`.

### 5.5 Messages

- A message is a string in a `messages/*.json` file, keyed by a dotted id.
- `src/lib/messages.ts`:
  - `msg(id, params?)` fills one in;
  - `has(id)` checks that an id exists;
  - the formatter supports:
    - `{name}` placeholders;
    - `{n, plural, one {…} other {…}}` (`#` is the number);
    - `{n, number}`, which formats the number in the language's locale, the same as today's `toLocaleString('en')`;
    - `{list, list}`, which joins a list with the language's list words, without the Oxford comma, as today.
  - Tags (`<code>…</code>`, `<strong>…</strong>`, `<em>…</em>`, `<a href="{url}">…</a>`) are left as they are for the
    web's `<Message>` component, `src/components/Message.tsx`, which renders them as elements.
  - For the CLI and for plain contexts, `plain(id, params)` strips the tags.
- Today's sentence builders read the language section:
  - `plural`, `wordList`/`andList`, `capitalise`, `lowerFirst` and `numberWord`;
  - the a/an rule (`config/fields.ts`);
  - "the" or "Your" (`fromSentence.ts`).
- The regex surgery on labels goes. It is replaced by separate message ids for each form needed:
  - `.replace(/^required /,'')`;
  - `.replace(/s$/,'')`;
  - `.replace(/^Keep/,'keep')`.
- Large prose blocks are long messages. Their structure (paragraphs, lists, tables) stays in the component, or in the
  prompt builder; each paragraph or cell is one message. This covers the Scoring page, the CLI's `OVERVIEW` and
  `CONFIG_HELP`, and the prompt documents. A document's shape is code; its words are data.
- Test files keep asserting on the English output, so they pin that the catalogue reproduces today's text.

### 5.6 Language hooks

Some English assumptions are algorithms, not data. They stay code behind a named hook per language: an object in
`src/lib/language.ts` keyed by the language's `hooks` id, today only `en`. There are two:

- the two-letter shape (first letter plus last consonant), which uses the vowel set;
- the rules-text parser's control flow, which takes its vocabulary from `rule-text.json` but keeps its matching order
  in code.

A new language either reuses `en`'s hooks with its own data, or adds its own hook object: code reviewed like any other.

### 5.7 Limits and presets

- `limits.json` holds every limit a user can meet, and every work budget:
  - `MAX_LENGTH`, `MAX_COUNT`, the `MAX_*` counts and `MAX_TARGET_BITS`;
  - `MAX_HINT_LENGTH`, `MAX_MADE_HINT_LENGTH` and `MAX_RULES_TEXT_LENGTH`;
  - `MAX_CONFIG_BYTES` and `MAX_MAPPING_LENGTH`;
  - `FIT_BUDGET`, `SPELLING_BUDGET` and `FIT_FIXES_WORK`;
  - `VERSION_WALK_WORK`, `MAX_SENTENCE_DRAWS` and `MAX_TARGET_DRAWS`;
  - the ranges (shrink-from, target length, number range);
  - `SLOW_MS`.
- The exported names stay as aliases read from the bundled catalogue (decision 9).
- `presets.json` holds:
  - the requirement fields' defaults (today `validation.ts`'s `FIELDS`), with label ids;
  - the strength presets, the site presets (rules, note and hint ids) and the typing modes;
  - the mode profiles: values, and `unused` reasons as message ids;
  - the choices: comfort, separator, sort, shrink, length tag and app mode;
  - the default sentence options, the sort order table and the comfort shares.
- The CLI's own defaults (`COUNT_AT_TERMINAL`, `COUNT_PIPED`, the wizard's question order and probe values) go in
  `presets.json` under `cli`.
- The web's breakpoints and timings (`SETTLE_MS` and others) are layout code and stay in `src/components/hooks.ts`.

## 6. Phases

Lowest risk first. Each phase moves its data, switches every reader to the catalogue, deletes the old constants and
helpers, updates the README beside the code and the feature files' `sources`, and ends green (decision 10).

| Phase | Moves | Main files today |
| --- | --- | --- |
| 0. Foundation | The catalogue's skeleton, schema, `loadCatalog`/`useCatalog`/`catalog()`/`derived`, startup loading in the three entries and the vitest setup, the boundaries rules, the golden master | new; `main.tsx`, `bin.ts`, `index.ts`, `boundaries.test.ts` |
| 1. Words and lexicons | The six word lists, small words, ease exclusions, number and scale words, padding sequences, memorable digit sets, vowels, the common passwords | `words.ts`, `text.ts`, `ease.ts`, `readings.ts`, `ruleText.ts` (number words), `fluff.ts`, `strength.ts`, `commonPasswords.ts`, `common.ts` |
| 2. Swaps | Every swap set, the generic manager (§5.2), tag symbols, end punctuation | `twists.ts`, `ease.ts`, `mappingSettings.ts`, `fromSentence.ts`, `generate.ts` |
| 3. Keyboard | The layout, costs, time models, class sizes, all symbols, default allowed symbols; key rolls and walks derived from the layout | `keyboard.ts`, `grammar.ts`, `strength.ts`, `difficulty.ts`, `sitePresets.ts`, `validation.ts`, `explain.ts` |
| 4. Grammar | Clauses, phrase starts, pools, priorities, joiner, comfort shares, number range; the language hooks (§5.6) | `grammar.ts`, `text.ts`, `score.ts` |
| 5. Presets, scoring and limits | Stable ids (decision 5), requirement defaults, all presets and profiles, choices, measures, criteria, rubrics, bands, scenarios, zxcvbn tables, limits and budgets, the CLI's defaults | `validation.ts`, `generate.ts`, `sitePresets.ts`, `difficulty.ts`, `modeProfiles.ts`, `choices.ts`, `score.ts`, `readings.ts`, `zxcvbnReading.ts`, `fromSentence.ts`, `fitFixes.ts`, `pipeline.ts`, `config/*`, `cli/fields.ts`, `cli/constraints.ts`, `cli/wizard.ts` |
| 6. Rules-text vocabulary | `ruleText.ts`'s cues, kind words, length patterns and choice patterns, as regex sources | `ruleText.ts` |
| 7. Core and CLI messages | The message formatter (§5.5), then every message in `src/lib` and `src/cli` | about 25 files |
| 8. Web text and documents | `<Message>`, then every component's text, the Scoring page, the Fun page, and the two prompt documents | `App.tsx`, `src/components/*`, `src/state/*`, `frameGuard.ts`, `src/prompts/*` |
| 9. Close | The documents (§8), the spec and plan deleted, the roadmap row | docs |

## 7. Verifying "nothing changes"

A golden master, written once from `main` before phase 0 and compared after every phase. It is
`src/golden.test.ts`, run only with `GOLDEN=1`, and it writes to the git-ignored `.golden/`. It records:

- seeded `generate` over every typing mode × site preset × strength preset, with drawn and given sentences;
- `scorePassword` over a corpus of 2,000 passwords and hints, with all four readings;
- `explain` and the fitting steps for the same;
- every rules-text example in the tests, read again;
- every config field's description and every value error;
- `tep`'s output (through `main` with a fake `Io`) for a corpus of invocations: every help topic, each flag with a valid and an invalid value, `generate` under each preset, the config commands, and scripted wizard transcripts;
- the two prompt documents;
- the app rendered in jsdom (Testing Library, as `src/App.test.tsx` does) on each page, with the text of every
  card, panel and dialog the unit tests open, after a seeded generate.

The full e2e suite is the second net: it asserts on the English text across every page and state.

The test fails on the first difference and prints it. The master is deleted in phase 9, with the spec.

## 8. Documentation

- `src/catalog/README.md`: what each file holds, the schema, how to add a language or a layout.
- `src/lib/README.md`: "Every algorithm … preset, label …" becomes: the algorithms are here, the data is in the
  catalogue.
- `docs/decisions.md`: a section "The configuration library", with decisions 1 to 10.
- `docs/algorithm-flow.md`: points each table to its catalogue file.
- `packages/core/README.md`: `loadCatalog`, `useCatalog`, and the constants as the bundled catalogue.
- The feature files' `sources` add the catalogue's files they draw on.
- `docs/ARCHITECTURE.md`: the catalogue in the stack.

## 9. Risks

- **Seeded draws move if any list's order changes.** Lists are copied in order, and the golden master catches any
  slip.
- **Module-load order.** A table computed at import time that reads `catalog()` before startup would read the
  fallback. Every derived table goes through `derived()`, and a test installs a different catalogue and checks that
  the derived tables follow it.
- **Bundle size.** JSON inlined in place of TS literals is about the same size, and messages as strings are smaller
  than JSX. The build's size is recorded before and after.
- **Message coverage.** A string left in the code is easy to miss. Phase 9 ends with a check that `src/lib`,
  `src/cli`, `src/components`, `src/state` and `src/prompts` hold no English prose outside the catalogue. It is a
  test that scans string literals and JSX text for two or more words, with a short allow-list: ids, CSS classes,
  test titles, log tags.
- **Effort.** Phases 7 and 8 are about 500 messages. They are mechanical but long, and are split file by file within
  the phase.
