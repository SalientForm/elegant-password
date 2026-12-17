# The catalogue

`src/catalog/` is the configuration library: the data the core reads, kept apart from the code that reads it. It is
plain JSON with a zod schema, so a second language or keyboard layout is a second folder of the same files, not a code
change wherever English or QWERTY is assumed. "Config" already means the user's settings (`tep.yml`, `src/lib/config/`),
which say *which* preset or swap a user chose; the catalogue says what the presets and swaps *are*.

The data moves in phase by phase (EP-M2.1, `docs/plans/2026-12-17-configuration-library-plan.md`). Today it holds the
schema, the loader and the three parts: the language's words and lexicons and its common passwords, and the layout's
id.

## Parts

A catalogue is one of each kind of part, `{ shared, layout, language }`. The bundled one is `shared`, `us-qwerty` and
`en`.

| Folder | Holds | Files today |
| --- | --- | --- |
| `shared/` | Data that is the same in every language: limits, presets, scoring tables, measures | `limits.json` (empty) |
| `layouts/<id>/` | A keyboard layout | `layout.json`: its `id` |
| `languages/<code>/` | Words, grammar, swaps, the rules-text vocabulary and messages | `language.json`, `words.json`, `common-passwords.json` (below) |

### languages/en/

- `language.json`: what the core needs to know about the language itself:
  - `locale` and `hooks` (which language hooks its algorithms use);
  - `alphabet`, `vowels` (dropped from shortened words), `strengthVowels` (Strength's: `y` counts) and
    `vowelStandIns` (`@!|`);
  - `smallWords`, the first to become initials or be dropped;
  - `easeExcluded`, spellings a deliberate swap for typing ease must not make;
  - `numberWords` (a count as a sentence spells it, to twelve) and `scales` (large figures' words);
  - `ruleNumberWords`, `units` and `tens`, the number words the rules-text reader turns into figures;
  - `paddingSequences`, padding's memorable runs of digits by length (the first list one digit long, and so on);
  - `memorableDigitSets`, the runs Strength reads as one pick besides repeats and steps of one.
- `words.json`: the sentence grammar's six word lists and `wordLength`, the 3-8 letters every word has.
- `common-passwords.json`: the 10,001 most common passwords, most common first, and their `source`. It is written by
  `pnpm common:passwords` (`scripts/commonPasswords.mjs`) from SecLists' `10k-most-common.txt`; never edit it by hand.

Seeded draws index into the lists, so their order is part of the data: a word moved changes every password drawn after
it.

### The word lists

2,242 words in total. Every word is lowercase a-z, 3-8 letters, easy to remember, and fits its slot:

| List | Slot | Example |
| --- | --- | --- |
| `adjectives` | describe a plural noun | sleepy |
| `nouns` | plural, subject or object | otters |
| `verbs` | transitive, plural present | paint |
| `adverbs` | sit before the verb | gently |
| `endings` | close the sentence | tonight |
| `prepositions` | open a trailing phrase | near |

The lists were hand-written and spell-checked against the dwyl english-words list. A 2026-10-15 review swapped 169
hard-to-type, uncommon words for easier ones ("tweedy", "fjords", "squirt"); memorable words were then added back on top
("unicorns", "narwhals", "zap"), since any easy-to-remember word is valid. 107 of the 169 came back that way. Of the
other 62, three were restored once deliberate swaps for typing ease existed (`src/lib/ease.ts`), as their swap puts them
inside the balanced comfort share: "blazing" (blasing), "bleak" (bleek) and "seize" (seise). No swap helps the rest
enough, so they stay out.

## Files

- `schema.ts`: one zod schema per file, grouped by part, and the `Catalog` type. Every object is strict: a key the
  schema does not know is a mistake. A part's key is its file's name in camelCase: `commonPasswords` is
  `common-passwords.json`.
- `load.ts`:
  - `loadCatalog(parts)` checks each part's files with its schema, then the files against each other, and returns the
    catalogue frozen. A language's words, small words and vowels must be spelled in its alphabet, each list word must
    be within `wordLength` and on its list once, `units` and `tens` must be rule number words, each padding run as
    long as its place says, and each common password listed once;
  - a failure throws a `CatalogError` naming each problem's file and path (`languages/en/language.json at locale`);
  - `bundled()` is the English catalogue, built once.
- `load.test.ts`: the bundled catalogue passes; broken ones fail with their file and path.
- `words.test.ts`: the English word lists hold only lowercase words of 3-8 letters, once each, and a broken list fails.

## How it is read

- The core reads only through `src/lib/catalog.ts`:
  - `catalog()` is the installed catalogue, or the bundled one when none was installed;
  - `derived(key, build)` is a table built from it, once for each catalogue.
- Each entry point installs the catalogue with `useCatalog` before anything else:
  - the web app's `src/main.tsx`, which shows the error page when the check fails;
  - `tep`'s `main` (from `src/cli/bin.ts`), which exits with code 4;
  - the tests' `src/test.setup.ts`.
- A table built from the data is never a module-level constant: a constant is computed when its module is imported,
  before startup installs anything. It goes through `derived`, which also rebuilds it when another catalogue is
  installed.

## Rules

`src/boundaries.test.ts` holds them:

- the catalogue imports only itself (its files and its JSON) and `zod`;
- it names no browser or Node global;
- the front ends reach it only through `src/lib/catalog.ts`;
- in the browser bundle, `schema.ts` may take `zod`.

## Adding a language or a layout

Once the data has moved in: copy `languages/en/` (or `layouts/us-qwerty/`) to a folder of its own, translate or
re-map every file, and load it with `loadCatalog` in place of the bundled part. The schema checks each file; the
cross-checks in `load.ts` check the parts against each other. A language whose algorithms differ from English (the
two-letter shape, the rules-text reader) needs hooks of its own in `src/lib/language.ts`, named by `hooks`.
