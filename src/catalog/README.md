# The catalogue

`src/catalog/` is the configuration library: the data the core reads, kept apart from the code that reads it. It is
plain JSON with a zod schema, so a second language or keyboard layout is a second folder of the same files, not a code
change wherever English or QWERTY is assumed. "Config" already means the user's settings (`tep.yml`, `src/lib/config/`),
which say *which* preset or swap a user chose; the catalogue says what the presets and swaps *are*.

The data moves in phase by phase (EP-M2.1, `docs/plans/2026-12-17-configuration-library-plan.md`). Today it holds the
schema, the loader and the three parts: the language's words and lexicons, its grammar, its swap sets and its common
passwords, the keyboard layout with its typing figures, and the comfort shares.

## Parts

A catalogue is one of each kind of part, `{ shared, layout, language }`. The bundled one is `shared`, `us-qwerty` and
`en`.

| Folder | Holds | Files today |
| --- | --- | --- |
| `shared/` | Data that is the same in every language: limits, presets, scoring tables, measures | `limits.json` (empty), `presets.json` (below) |
| `layouts/<id>/` | A keyboard layout | `layout.json`, `typing.json` (below) |
| `languages/<code>/` | Words, grammar, swaps, the rules-text vocabulary and messages | `language.json`, `words.json`, `grammar.json`, `swaps.json`, `common-passwords.json` (below) |

### shared/

- `presets.json`: the presets and the choices' values. Today `comfortShares`, the share of each word pool a typing
  comfort keeps, easiest-to-type words first: `strict` 0.4, `balanced` 0.7, `relaxed` 1. The comforts are the
  code's (a configuration names them); their shares rise from the strictest.

### layouts/us-qwerty/

- `layout.json`: the keyboard as the typing model sees it (`src/lib/keyboard.ts` builds its key table from it):
  - `rows`, from the top: each row's `base` and `shifted` characters, key for key, and its `offset`, the stagger in key
    widths (Tab 1.5, Caps Lock 1.75, Shift 2.25). A key's x is its row's offset plus its place; its y is the row;
  - `fingers`: the base keys each finger presses, left pinky to right pinky (the first four the left hand's);
  - `space`: the space bar's character and where the thumb meets it;
  - `shiftKeys`: where a pinky holds each Shift key;
  - `homeKeys` (`f`, `j`), where one-finger and one-hand typing start, and `pinkyHome` (`a`, `;`);
  - `pinkyReach` (1.3 key widths) and `oneHandShiftReach` (4): past them a key is a pinky stretch, or out of reach of
    the hand holding Shift;
  - `offModelPress`: the press a character with no key (é, £) is charged as, written as the character it types (`~`,
    a shifted press of the key furthest from home).
- `typing.json`: what typing on it costs and takes, and the characters it offers:
  - `cost`, each key-to-key move's cost; `seconds`, the typing-time models of ten fingers, two fingers and one hand
    (`src/lib/difficulty.ts`);
  - `classSizes`, how many characters each class holds for Raw's alphabet (`src/lib/strength.ts`);
  - `allSymbols`, every symbol on the layout (what a site accepts when it accepts anything), and
    `defaultAllowedSymbols`, the symbols a site is taken to accept when it says nothing;
  - `rowNames`, each row's name and the space bar's, as the card's "Why?" names them.

Nothing else holds the rows. The rows of letters a walk runs along (`qwertyuiop`, `asdfghjkl`, `zxcvbnm`) and the
halves of them a key roll runs along (`qwert`, `yuiop`, ...) are derived from `rows` and `fingers`, with the letters
of the language's alphabet (`keyboard.ts`'s `letterRows` and `rollRows`).

### languages/en/

- `language.json`: what the core needs to know about the language itself:
  - `locale` and `hooks`, which language hooks its algorithms use (`src/lib/language.ts`: the English assumptions
    that are algorithms, not data, such as the two-letter shape). The schema lists the hooks the code has
    (`LANGUAGE_HOOKS`), so a language cannot name hooks that do not exist;
  - `alphabet`, the letters a word is made of (with the digits: a sentence is split into words of them),
    `vowels` (dropped from shortened words, and passed over by the two-letter shape), `strengthVowels`
    (Strength's: `y` counts) and `vowelStandIns` (`@!|`);
  - `smallWords`, the first to become initials or be dropped;
  - `easeExcluded`, spellings a deliberate swap for typing ease must not make;
  - `numberWords` (a count as a sentence spells it, to twelve) and `scales` (large figures' words);
  - `ruleNumberWords`, `units` and `tens`, the number words the rules-text reader turns into figures;
  - `paddingSequences`, padding's memorable runs of digits by length (the first list one digit long, and so on);
  - `memorableDigitSets`, the runs Strength reads as one pick besides repeats and steps of one.
- `words.json`: the sentence grammar's six word lists and `wordLength`, the 3-8 letters every word has.
- `grammar.json`: the sentence grammar (`src/lib/grammar.ts` builds the templates and shapes from it). Every
  sentence is a clause, or two joined by the joiner, with a number before one of its noun phrases or none:
  - `clauses`, shortest first, each a complete sentence of word slots (`adj`, `noun`, `verb`, `adv`, `end`, `prep`);
    the order is the order sentences are planned in;
  - `joinedFirstClauseWords` (4): two clauses are joined only after a first clause that long, and any clause may
    follow; `joiner` (`and`), the one word of the joiner's slot (`and`);
  - `phraseStarts`, what a noun phrase follows (`null` for the sentence's start, then `verb`, `prep`, `and`), and
    `numberPlacements`, the slots a number goes before when they start one (`adj`, `noun`): "7 sleepy otters";
  - `numberRange` (2-99: plural nouns stay grammatical), the number when at most one digit is required, and
    `maxDigits` (4), the most a number has (every number that long is built, so it is at most 6);
  - `minPool` (12), the fewest words a comfort share cuts a pool to;
  - `pools`, the word list each word slot draws from;
  - `slotPriorities`: `small`, the slots whose initials glue onto the next word; `initial` and `shorthand`, the
    order slots become capital initials and two-letter words in;
  - `slotLabels`, each slot's name in the plan's breakdown and on the word chips (message ids from phase 7).

  The slots themselves are the code's (`SLOTS` in `schema.ts`): the code places the number and the joiner, and types
  each slot.
- `swaps.json`: every kind of swap, as swap sets (below), and two short lists padding and closing draw on:
  `tagSymbols`, the symbols each length tag may start with (`total`: `%`, `$`, `#`; `factor`: `@`), and
  `endPreference`, the closing marks a sentence's plan prefers (`.`, `!`, `?`), each in order of preference.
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

### The swap sets

Each set is an `id`, a `kind`, a `label` (its heading in the swaps panel; a message id from phase 7) and its `rules`.
The kind says what the set is for:

| Kind | Sets in English | What it is |
| --- | --- | --- |
| `symbol`, `digit`, `spelling` | `symbol` (12), `digit` (18), `spelling` (34) | Built-in swaps dropped onto random letters, each switchable; a set is a group in the swaps panel |
| `custom` | `custom` | The user's own swaps: they come from the settings, so its rules are empty and it gives them their label |
| `ease` | `ease` (18) | The deliberate swaps for typing ease (`src/lib/ease.ts`), sound-alike spellings of the built-in ones |

Rules are written in one notation (`swapRules.ts`), separated by spaces: `from>to`, with an optional position straight
after `from`:

| Rule | Applies |
| --- | --- |
| `a>@` | anywhere `a` is |
| `s^>z` | only at the very end of the word |
| `c!eiyhk>k` | not when the next letter is one of `e i y h k` |

`from` is lowercase letters of the alphabet, so neither a position mark nor the first `>` can be part of it, and `to`
is everything after that `>` but white space, so `l>!`, `ll>!!` and `a>^` each read one way. Only the ease set takes
positions: twists land anywhere. A rule's key, as a configuration's `swaps.off` names it, is `from>to` without its
position (`a>@`). The user's own swaps are never written in the notation: they are kept as `{ from, to }` pairs, and
checked by the swap manager, which allows any keyboard character in `to`.

Order matters here as in the word lists: seeded draws index into the built-in mappings, set by set, and ties between
ease swaps go to the rule listed first.

## Files

- `schema.ts`: one zod schema per file, grouped by part, and the `Catalog` type. Every object is strict: a key the
  schema does not know is a mistake. A part's key is its file's name in camelCase: `commonPasswords` is
  `common-passwords.json`.
- `swapRules.ts`: the swap notation's reader (`parseRule`, `parseRules`), shared by the loader's check and the swap
  manager (`src/lib/swaps.ts`).
- `load.ts`:
  - `loadCatalog(parts)` checks each part's files with its schema, then the files against each other, and returns the
    catalogue frozen. A language's words, small words and vowels must be spelled in its alphabet, each list word must
    be within `wordLength` and on its list once, `units` and `tens` must be rule number words, each padding run as
    long as its place says, and each common password listed once. Its grammar has each clause once, its joiner
    spelled in its alphabet, its slot priorities each naming a slot once (never the number), and its number range
    from 1, low to high, within `maxDigits`; the schema keeps its clauses to word slots and its pools to the lists of
    `words.json`. The comfort shares rise from the strictest. Its swap sets have ids once each, one `custom` set
    with no rules and one `ease` set, every rule in the notation with `from` in the alphabet, positions on the ease
    set only, ease swaps to letters only, no capital in a `to`, and no built-in key in two sets. Its layout has each
    character on the board once and none of the rows' white space, as many shifted characters as base ones in each
    row, every base key under exactly one finger, its home keys under their own hand and pinky, its off-model press
    on the board, its symbols on the board, symbols and each once (the default allowed ones among them), and a name
    for each row and the space bar. Across the parts, every swap's `to` is on the layout;
  - a failure throws a `CatalogError` naming each problem's file and path (`languages/en/language.json at locale`);
  - `bundled()` is the English catalogue, built once.
- `load.test.ts`: the bundled catalogue passes; broken ones fail with their file and path, the swap sets', the
  layout's, the grammar's and the comfort shares' included.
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
- Until the presets come into the catalogue (phase 5), the preset tables built when their module loads read the
  bundled catalogue's figures they name: the one-hand Shift reach in the typing modes' and rubric's words, the
  default allowed symbols, every symbol for the NIST preset and `tep`'s loosest answers, the comfort shares in the
  comfort choices' hints, and `maxDigits` as `MAX_DIGITS`, the most digits a rule may require.

## Rules

`src/boundaries.test.ts` holds them:

- the catalogue imports only itself (its files and its JSON) and `zod`;
- it names no browser or Node global;
- the front ends reach it only through `src/lib/catalog.ts`;
- only the swap manager, `src/lib/swaps.ts`, reads the swap data;
- in the browser bundle, `schema.ts` may take `zod`.

## Adding a language or a layout

Once the data has moved in: copy `languages/en/` (or `layouts/us-qwerty/`) to a folder of its own, translate or
re-map every file, and load it with `loadCatalog` in place of the bundled part. The schema checks each file; the
cross-checks in `load.ts` check the parts against each other. A language whose algorithms differ from English (the
two-letter shape, the rules-text reader) needs hooks of its own in `src/lib/language.ts`, named by `hooks`, and their id in `schema.ts`'s `LANGUAGE_HOOKS`.
