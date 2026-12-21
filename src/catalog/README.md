# The catalogue

`src/catalog/` is the configuration library: the data the core reads, kept apart from the code that reads it. It is
plain JSON with a zod schema, so a second language or keyboard layout is a second folder of the same files, not a code
change wherever English or QWERTY is assumed. "Config" already means the user's settings (`tep.yml`, `src/lib/config/`),
which say *which* preset or swap a user chose; the catalogue says what the presets and swaps *are*.

It holds the schema, the loader, the sources each front end loads it from and the three parts: the language's words and lexicons, its grammar, its swap sets,
its common passwords, its rules-text vocabulary and its messages, the keyboard layout with its typing figures, and the
shared presets, scoring tables, measures and limits. The algorithms that read them stay code, in `src/lib/`; the
decisions behind this split are in `docs/decisions.md` ("The configuration library").

## Parts

A catalogue is one of each kind of part, `{ shared, layout, language }`. The bundled one is `shared`, `us-qwerty` and
`en`. Its files are a base, loaded at startup, and domains, each loaded when a front end first needs it (below,
"Base and domains").

| Folder | Holds | Files today |
| --- | --- | --- |
| `shared/` | Data that is the same in every language: limits, presets, scoring tables, measures | `limits.json`, `presets.json`, `scoring.json`, `measures.json` (below) |
| `layouts/<id>/` | A keyboard layout | `layout.json`, `typing.json` (below) |
| `languages/<code>/` | Words, grammar, swaps, the rules-text vocabulary and messages | `language.json`, `words.json`, `grammar.json`, `swaps.json`, `common-passwords.json`, `rule-text.json`, `messages/core.json`, `messages/config.json`, `messages/cli.json`, `messages/web.json`, `messages/scoring-page.json`, `messages/prompts.json` (below) |

### shared/

- `limits.json`: every limit a user can meet and every work budget: the length and count ranges (`minLength` 1,
  `maxLength` 128, `minCount` 1, `maxCount` 20), `maxTargetBits` (256), the most of each option and class
  (`maxTwists`, `maxInitials`, `maxUppercase`...), `maxHintLength` (512) and `maxRulesTextLength` (2,000),
  `maxConfigBytes` and `maxMappingLength`, the `shrinkFrom` and `targetLength` ranges, the fitting budgets
  (`fitBudget`, `fitFixesWork`, `versionWalkWork`, `spellingBudget`), the draws (`maxSentenceDraws` 8,
  `maxTargetDraws` 3) and `slowMs` (2,000), the line past which one piece of work is a failure. Why each is what it is
  is in `schema.ts`. Cache sizes are tuning and stay code. The core reads them through `limits()`.
- `presets.json`: what a user starts from and picks from:
  - `requirementFields`: every requirement field in the form's order, with its default, its label (how messages name
    it) and, where it differs, its heading, both message ids (`DEFAULT_REQUIREMENTS` and `FIELD_LABELS` in the package);
  - `strengthPresets` (weakest first), `sitePresets` (the first, Typical, the defaults: it states no rules; a rule
    another leaves out is the default's; `{lengths}` in a note or hint is its length range, and its symbols may be
    the layout's, `{ "layout": "allSymbols" }`), `typingModes` and `defaultTypingMode`;
  - `modeProfiles`: each typing mode's options over the defaults, its strength a preset's id, and why an option has
    no use in it;
  - `choices`: the app modes, comforts, separators, sort orders, shrink styles and length tags, each with its id,
    aliases, label and hint, in the order they are shown, and the separator example;
  - `defaultSentenceOptions`, `sortOrders` (the default and each order's tie-breakers) and `comfortShares`, the share
    of each word pool a typing comfort keeps, easiest-to-type words first: `strict` 0.4, `balanced` 0.7, `relaxed` 1;
  - `cli`: `tep`'s own defaults: the count at a terminal (5) and piped (1), the order `tep config` asks the rules in,
    the loosest values and variants its questions are checked with, and the values in examples of flags.

  Every id and alias is a name a configuration may use (decision 5): `options.strength: master` is Master password.
  The ids the code acts on (the typing modes, comforts, sort orders...) are the code's, listed in `schema.ts`. Every
  label, hint, note and heading is a message id (`core.site.typical.label`), so the words are in `messages/core.json`.
- `scoring.json`: the difficulty rubric and the scores' tables: the `levels` and `levelWidth`, each criterion's name,
  what it measures, how its value reads and its standard (ten-finger) cut-points, each typing mode's `rubrics`
  (weights adding up to 100, in display order, and the criteria it reads its own way), the `memorability` weights,
  the badges' `bands`, `strengthWords`, the `attackScenarios`, zxcvbn's words' bands and crack times, Strength's
  figures and the fields each planning problem comes down to. The names, measures, level and strength words, attack
  scenarios and zxcvbn's words are message ids.
- `measures.json`: what each typing mode's options measure at the Typical site rules. `pnpm measure:modes` writes it;
  never edit it by hand.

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
  - `rowNames`, each row's name and the space bar's, as the card's "Why?" names them (message ids).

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
  - `memorableDigitSets`, the runs Strength reads as one pick besides repeats and steps of one;
  - `list`, how a list is joined (`separator` `, `, `and` ` and `, `or` ` or `: no Oxford comma), and
    `indefiniteArticle`, the word before a noun (`a`, or `an` before one of its `vowels`);
  - `fullStop`, the mark that ends a sentence (`.`, left out when a sentence is carried into another as a clause:
    `asClause` and `withoutFullStop` in `text.ts`), and `sentenceEnds`, the marks a sentence may already end with
    (`.?!`: `asSentence` adds the full stop only when none is there).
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
  - `slotLabels`, each slot's name in the plan's breakdown and on the word chips (message ids).

  The slots themselves are the code's (`SLOTS` in `schema.ts`): the code places the number and the joiner, and types
  each slot.
- `swaps.json`: every kind of swap, as swap sets (below), and two short lists padding and closing draw on:
  `tagSymbols`, the symbols each length tag may start with (`total`: `%`, `$`, `#`; `factor`: `@`), and
  `endPreference`, the closing marks a sentence's plan prefers (`.`, `!`, `?`), each in order of preference.
- `common-passwords.json`: the 10,001 most common passwords, most common first, and their `source`. It is written by
  `pnpm common:passwords` (`scripts/commonPasswords.mjs`) from SecLists' `10k-most-common.txt`; never edit it by hand.
- `rule-text.json`: the vocabulary the rules-text reader (`src/lib/ruleText.ts`) reads a site's pasted rules with
  (below).
- `messages/core.json`, `messages/config.json`, `messages/cli.json`, `messages/shell.json`, `messages/web.json`,
  `messages/scoring-page.json`, `messages/prompts.json`: every sentence the core, a configuration (`src/lib/config/`:
  the settings' descriptions, value errors, the checker's and the YAML reader's problems, the YAML text's comments),
  tep (`src/cli/`: help, flags, errors, the wizard, output), the web app's shell (`src/App.tsx` and the frame guard:
  the header, the navigation, the notice in another site's frame), its pages (`src/components/`, `src/state/`: every heading, label, button, tooltip, hint and notice), the Scoring page's prose
  and the Fun page's two prompt documents (`src/prompts/`: each heading, paragraph, list item and table heading of
  the rebuild prompt, `prompts.spec.*`, and of the CLI prompt, `prompts.cli.*`) say, by key (below). `messages/` has
  one file a front end or area (`MESSAGE_FILES` in `names.ts`); a file's name in camelCase is its messages' first
  word (`scoring-page.json`'s are `scoringPage.*`).
  `core.json` is the base's; every other file is a domain, `messages.<file>` (below). tep and the package carry
  `config` and `cli`; `web`, `scoringPage` and `prompts` are the web app's alone. The web app needs `cli` too: the
  Fun page's CLI prompt shows tep's real output.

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

Each set is an `id`, a `kind`, a `label` (its heading in the swaps panel), `one` (one of its swaps, as a sentence
names it: "a symbol swap") and its `rules`; `label` and `one` are message ids.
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

### The rules-text vocabulary

`rule-text.json` holds every word and pattern the reader matches; the reader keeps the order it reads in (the
language's hooks, below). By the time a pattern runs, the text is plain lowercase ASCII, one rule to a line, with
number words made figures (`language.json`'s `ruleNumberWords`), so the patterns are written for that:

- what normalising rewrites: `abbreviations` whose full stop ends no sentence (`e.g.` reads `eg`), `signs` read as
  words (`≥` is `at least`), `classRanges` that name a kind standing alone (`A-Z` is `uppercase`; read before the
  text is lowercased) and `noise`, words that would be misread ("base 10 digits" is not ten of them);
- symbol lists: the `listJoiners` that may join their symbols ("! or @"), the `listCue` that makes two symbols a list
  rather than punctuation, and the `exampleCue` that makes a list examples ("such as !@#") rather than the set;
- `lengths`: the length patterns, read in order, each with what its numbers say (`reads`: `exactly`, `range`, `min`,
  `above`, `max`, `below`) and whether it needs a clause about length (`needs`: `aboutLength`, or `namesLength` for a
  bare range such as "Length: 8-64"), and `bare`, a number of characters with no cue (a minimum);
- `kinds`: how each kind of character is mentioned (`symbol`, `upper`, `lower`, `digit`, `space`, `letter`). `space`
  leaves out "blank" alone: "cannot be blank" is about empty fields;
- `cues`: the words that give a mention its meaning, by polarity, in the order they are tried where two start at one
  place: `optional`, `ignored` (no cue at all: "no fewer than" is a length), `ruledOut`, `allowed`, `required`;
- the patterns around a mention: `countTail` and `countAfter` (a count before or after it), `split` (what cuts the
  words around it into pieces), `edge` ("leading", "end": a rule about spaces there is not about spaces), `except`
  ("any symbol except"), `choice` ("at least 3 of the following 4"), `orGap` ("a number or a symbol") and `onlyAlnum`
  ("letters and numbers only");
- the orders of kinds: `usualKinds` (what "3 of 4 character types" means when it names none), `saidOrder` (the order
  kinds are said in) and `cheapest` (the order a choice keeps them in: letters, then the cheapest to type).

Patterns are regular-expression sources (in JSON, every backslash doubled), with two additions (`patterns.ts`), so a
long pattern reads as what it says and shared parts are written once:

| Written | Means |
| --- | --- |
| `{minCue}` | the piece `minCue` from `pieces`, put in where it is named; a piece may name others, never itself |
| `["at least", "minimum"]` as a pattern | alternatives: the pattern is `at least\|minimum` |
| `["at least", "minimum"]` as a piece | the same, put in as one group, `(?:at least\|minimum)`, so its alternatives never reach past it |

A placeholder is a name in braces starting with a letter, so a count such as `\\d{1,3}` is never one. The pieces are
expanded when the catalogue is compiled, so the patterns the reader runs are exactly the ones written out in full;
nothing is composed in code but what the code itself adds: the word boundaries round each polarity's cues, the `g`
flag where every match is read or replaced, and the patterns built from word lists (`abbreviations`, `signs`,
`classRanges`, `listJoiners`, and `language.json`'s number words), each word matched as itself.

There are no flags in the file: whether a pattern is global is how the reader uses it (every match, or the first,
or a test), and a `g` on a pattern it tests would make the test remember where it stopped. The groups a pattern
captures are the reader's to read, so the loader counts them: a length pattern captures its numbers (one, or two for
a range), `bare` one, `countTail` three (a cue that makes it a most, the count, "of each"), `countAfter` two (the count
after a colon or after a cue), `choice` six (the count, "following", the total, "following" again, a class word after
"of", a class word alone), and a cue none.

Symbols are not vocabulary. The characters a symbol list is made of are ASCII's punctuation, all the normalised text
has; they are the same in every language and are not the layout's (a layout's symbols past ASCII never reach the
reader), so their character classes stay in the reader (`ruleText.ts`), as do the quotes and brackets round a list,
the bullets and list markers, and the punctuation that ends a clause.

### Messages

Every sentence, label, hint, warning, step and problem the core and tep give is a message: `messages/core.json` maps
a key (`warning.noSwaps`) to its text, and the code names it by id, the file's name and the key
(`core.warning.noSwaps`); `config.json` holds `config.*`, `cli.json` `cli.*`, `shell.json` `shell.*`, `web.json` `web.*`,
`scoring-page.json` `scoringPage.*` and `prompts.json` `prompts.*`. tep formats with `plain`: a terminal shows no
tags. The web app formats plain text (a text node or an attribute) with `plain` too, and text with tags with `<Message>` (`src/components/Message.tsx`),
which draws each tag as its element from `msgNodes(id, params)`, the message read into runs of text and tags; a value
is always text there, never a tag. A layout (help's columns, the review screen, the example config, a page's
paragraphs, lists and tables, a prompt document's headings, lists and tables) stays code, and takes each paragraph,
cell and comment from a message. A prompt document is Markdown, read with `plain` (`say` in `src/prompts/markdown.ts`):
its code spans and emphasis are Markdown, never tags, and a brace or backslash in it is escaped. Every file, module
and exported name a prompt cites in a code span must exist (`src/prompts/cited.test.ts`), so an edit to a prompt
message cannot name code that is gone.
The data names messages the same way: a label in `presets.json` is `core.site.typical.label`. `src/lib/messages.ts`
formats them: `msg(id, params)` keeps the tags, `plain(id, params)` drops them; a missing message or parameter
throws.

A message is text with arguments in braces, a small part of ICU MessageFormat:

| Written | Gives |
| --- | --- |
| `{name}` | the parameter as it is (text, or a number as `String` gives it) |
| `{n, number}` | a number in the language's locale (`Intl.NumberFormat`): `10,001` |
| `{items, list}`, `{items, list, or}` | a list joined with `language.json`'s list words: `a, b and c`, `a, b or c` |
| `{n, plural, =0 {none} one {# word} other {# words}}` | the case for the number: an exact `=N` first, then the language's plural category (`Intl.PluralRules`); `other` is required; cases may hold arguments and plurals of their own |
| `#` in a plural case | the case's number, as `String` gives it (`1000`): write `{n, number}` for `1,000` |
| `<code>`, `<strong>`, `<em>`, `<a href="{url}">` | tags, which must close in order: `msg` keeps them, `plain` drops them |

Escaping: a backslash makes the next character literal, so `\{`, `\}`, `\#`, `\<` and `\\` are a brace, a hash,
an angle bracket and a backslash (in the JSON file, `"\\{"`). Apostrophes are always literal (unlike ICU), and a `<`
that starts no known tag is text. A parameter's value is never read as a message, so a user's sentence or password
can hold anything.

The loader reads every message and refuses one that does not parse, and checks that every id the data names (all
`core.*`) is in a message file of the parts loaded and takes only the parameters its reader passes (a site's note
`{lengths}`, a comfort's hint `{share}` and `{dropped}`, a typing mode's and a measure's `{oneHandShiftReach}`).

What stays English in the code: an error thrown for a caller's mistake (a `TypeError` or `RangeError` the front ends
prevent before calling, such as an unknown swap set's id or a password past the longest scored) or for a broken
invariant, the formatter's own errors, and identifiers that are stored or compared (zxcvbn's estimator name, problem
codes, ids). These are for the developer reading a stack trace, not the person using the app, so they are not
messages. Anything a front end shows is: a returned problem, warning, step, note, label or hint, and every
`RequirementsError`. Also left as they are: words the code only quotes from elsewhere (Node's and the YAML reader's
error text, zod's for a shape problem its schema never makes), and in `tep`, the error when its catalogue fails the
check (there is no catalogue to read it from) and the last-resort report of a bug (it must hold even when the bug is
in reading a message). In the web app, the same goes for the error page (`src/App.tsx`'s boundary, which also shows a
catalogue that failed its check), and for `index.html`'s title and description, which the browser shows before any
script runs. Command, flag and key names (`tep g`, `--max-length`, `rules.max-length`, the YAML in help's example
config) are identifiers, not words, as are class names, element ids and storage keys; notation (a range's `–`, a
swap's `→`, `<` and `≥`) is not words either.

`coverage.test.ts`, the prose scan, holds this: it parses every file of `src/lib`, `src/cli`, `src/components`,
`src/state`, `src/prompts`, `src/App.tsx` and `src/frameGuard.ts` and fails on a string, template or JSX text of two
or more words, except in a test, a type, a `new Error`, `TypeError` or `RangeError`, a class name, a link's `rel` or a
`tep` command, and the few texts its `ALLOWED` list names with their reasons. A sentence it finds belongs in a message
file.

## Base and domains

A front end does not load every file at startup, only those its first page reads; the rest load when a page that needs
them is first shown.

- **The base** is every file the core reads on any page: `shared/` (all four files), the layout (both), and the
  language's `language.json`, `words.json`, `grammar.json`, `swaps.json` and `messages/core.json`. `loadCatalog`
  checks it at once, and the data in it names only `core.*` messages (the cross-check says so), so a page that has
  loaded nothing else can still show every label the data names.
- **A domain** is one more file of the language, read only by some pages or commands. Each is named in `schema.ts`
  (`DOMAIN_SCHEMAS`, its schema) and `load.ts` (`DOMAIN_CHECKS`, its own checks, given the checked base too):

  | Domain | File | Read by | Its own check |
  | --- | --- | --- | --- |
  | `commonPasswords` | `common-passwords.json` | every score (`src/lib/common.ts`) | each password once |
  | `ruleText` | `rule-text.json` | the rules-text reader (`src/lib/ruleText.ts`) | every pattern compiles, with the groups the reader takes |
  | `messages.config` | `messages/config.json` | a configuration's checks and texts (`src/lib/config/`) | every message parses |
  | `messages.cli` | `messages/cli.json` | tep, and the Fun page's CLI prompt | every message parses |
  | `messages.shell` | `messages/shell.json` | the web app's shell, before any page or the catalogue has loaded | every message parses |
  | `messages.web` | `messages/web.json` | the web app's pages | every message parses |
  | `messages.scoringPage` | `messages/scoring-page.json` | the Scoring page | every message parses |
  | `messages.prompts` | `messages/prompts.json` | the Fun page's two prompts | every message parses |

A front end's **source** gives the base's files and, for each domain it offers, either its file (checked and
installed with the base) or a loader, `() => Promise<file>`: a dynamic `import()` of the JSON, which a bundler puts in
a chunk of its own, called the first time the domain is loaded and checked then. A domain a source leaves out is not
part of that catalogue.

| Source | Front end | Domains as files | Domains as loaders |
| --- | --- | --- | --- |
| `bundled.ts`, `bundled()` | tep (`src/cli/bin.ts`), the package (`src/lib/index.ts` names it the default) | `commonPasswords`, `ruleText`, `messages.config`, `messages.cli` | none: the web app's four are left out |
| `web.ts`, `webCatalog()` | the web app (`src/pages.ts`) | `messages.shell`, `messages.web` | every other one (`webDomains.ts`) |
| `complete.ts`, `complete()` | the tests (`src/test.setup.ts`) | every one | none |

The web app shows its shell first, with nothing of the catalogue but `shell.json` (`shell.ts`, read through
`useShellMessages` until there is a catalogue, which holds and checks the same file). The catalogue itself, base and
all, is a chunk that loads with the first page. `loadPage` (`src/pages.ts`) asks at once for a page's code, the
catalogue and the domains the page reads (`PAGE_NEEDS`), and `<Needs page>` (`src/components/Needs.tsx`) waits for
them behind the loading animation, in a committed render rather than by suspending, so a page's first render runs
once. The
Passwords page needs `commonPasswords`, `ruleText` and `messages.config`, and stays mounted behind the other pages,
so these load on every first page; `src/main.tsx` starts loading them, and the needs of the page the address names,
before the first render. The Scoring page adds `messages.scoringPage`; the Fun page `messages.prompts` and
`messages.cli`, each fetched with the page's code. A domain that fails its check rejects with its `CatalogError`,
which reaches the error page, as a base's failure does.

To add a domain: name it in `DOMAIN_NAMES` in `names.ts` (a message file also in `MESSAGE_FILES`); give its file a
schema in `DOMAIN_SCHEMAS` in `schema.ts`; add its checks to `DOMAIN_CHECKS` in `load.ts`; give it to each source that offers it (a file in
`bundled.ts` or `complete.ts`, a loader in `webDomains.ts`); read it only through `domain(name)` (`src/lib/catalog.ts`), in
a `derived` table's build if a table is made from it; and list it in the needs of each page that reads it.
`src/boundaries.test.ts` checks which files each front end carries.

## Files

- `schema.ts`: one zod schema per file, grouped by part, the domains' (`DOMAIN_SCHEMAS`, `DomainData`)
  and the `Catalog` type, the base. Every object is strict: a key the schema does not know is a mistake. A part's key
  is its file's name in camelCase (`words` is `words.json`), and so is a domain's: `commonPasswords` is
  `common-passwords.json`, `messages.scoringPage` `messages/scoring-page.json`.
- `names.ts`: the message files' and the domains' names, without their schemas, so reading by name loads no zod.
- `store.ts`: each catalogue's domains, where they come from and which are in, and `CatalogError`. The core's accessor
  reads through it, so it needs neither `load.ts` nor zod.
- `swapRules.ts`: the swap notation's reader (`parseRule`, `parseRules`), shared by the loader's check and the swap
  manager (`src/lib/swaps.ts`).
- `patterns.ts`: how the rules-text vocabulary's patterns are written (`expandPattern`: pieces and alternatives),
  shared by the loader's check and the rules-text reader (`src/lib/ruleText.ts`).
- `messageFormat.ts`: the message syntax's reader (`parseMessage` into parts, `MessageSyntaxError` naming the
  character it stopped at, `messageArgs`), shared by the loader's check and `src/lib/messages.ts`.
- `load.ts`:
  - `loadCatalog(parts, domains)` checks each part's files with its schema, then the files against each other, and
    returns the catalogue frozen; then it checks and installs each domain given as a file, and keeps each loader for
    `loadDomain`. A language's words, small words and vowels must be spelled in its alphabet, each list word must
    be within `wordLength` and on its list once, `units` and `tens` must be rule number words, and each padding run
    as long as its place says; each common password is listed once (its domain's check). Its grammar has each clause once, its joiner
    spelled in its alphabet, its slot priorities each naming a slot once (never the number), and its number range
    from 1, low to high, within `maxDigits`; the schema keeps its clauses to word slots and its pools to the lists of
    `words.json`. The comfort shares rise from the strictest. Its swap sets have ids once each, one `custom` set
    with no rules and one `ease` set, every rule in the notation with `from` in the alphabet, positions on the ease
    set only, ease swaps to letters only, no capital in a `to`, and no built-in key in two sets. Its layout has each
    character on the board once and none of the rows' white space, as many shifted characters as base ones in each
    row, every base key under exactly one finger, its home keys under their own hand and pinky, its off-model press
    on the board, its symbols on the board, symbols and each once (the default allowed ones among them), and a name
    for each row and the space bar. The shared files: each least limit at most its most, the defaults and strength
    presets within the limits; each preset list's ids and aliases naming one entry, every id the code knows listed,
    the strength presets weakest first, the first site preset stating no rules, a profile's strength an existing
    preset, each order's tie-breakers the other orders; each rubric's weights adding up to 100 and its own readings
    of criteria it weighs, cut-points in order, green above yellow, memorability's weights adding up to 1. Across the
    parts, every swap's `to` is on the layout, and so are the presets' symbols. The rules-text vocabulary (its
    domain's check): every pattern,
    its pieces put in, compiles, no piece names one that is not there or itself, each pattern captures the groups
    the reader takes from it, and the orders of kinds name each kind once, the said and cheapest orders every one.
    Every message parses (each message file's own check), and every message id the data names is in `core.json` and
    takes only the parameters its reader passes;
  - a failure throws a `CatalogError` naming each problem's file and path (`languages/en/language.json at locale`);
  - `loadDomain(catalog, name)` loads one domain (the same promise for each call), `domainOf` reads one and throws,
    naming it, when it is not installed, and `domainLoaded` and `offersDomain` say whether it is. The domains are
    held by the catalogue they belong to (a `WeakMap`), so installing another catalogue leaves each one's own.
- `base.ts`: `BASE_PARTS`, the bundled base's files.
- `bundled.ts`, `web.ts`, `complete.ts`: the sources (above), each a module of its own, so a front end carries only
  the files its source imports: tep and the package never the web's words, the web app's first load none of the
  domains it loads later.
- `load.test.ts`: the bundled catalogue passes, and each source offers and installs the domains above; broken ones
  fail with their file and path, the swap sets', the layout's, the grammar's, the presets', the limits', the scoring
  tables', the domains' and the messages' included.
- `words.test.ts`: the English word lists hold only lowercase words of 3-8 letters, once each, and a broken list fails.
- `coverage.test.ts`: the prose scan (above, "What stays English").

## How it is read

- The core reads only through `src/lib/catalog.ts`:
  - `catalog()` is the installed catalogue, or the default one (`setDefaultCatalog`) when none was installed; with
    neither, it throws;
  - `domain(name)` is one of its domains, and throws, naming it, when it was not loaded first; `loadDomains(names)`
    loads some (the same promise for the same names, settled at once when they are loaded, rejecting with the
    `CatalogError` of one that fails its check) and `domainsLoaded(names)` says whether they are;
  - `derived(key, build)` is a table built from it, once for each catalogue;
  - `limits()` is its `limits.json`, read often enough to have an accessor of its own;
  - its messages are formatted by `src/lib/messages.ts` (`msg`, `plain`, `msgNodes`, `has`, `joinList`,
    `formatNumber`), which reads each message once for each catalogue, when it is first said, from `core.json` or
    from the domain of its file, looked up then, so a message file loaded later is found.
- Each entry point installs the catalogue with `useCatalog` before anything else:
  - the web app's `src/pages.ts` loads and installs `webCatalog()` behind the shell, with its first pages, and a
    check that fails reaches the error page; until then only the `shell.*` messages can be read;
  - `tep`'s `main` installs the one `src/cli/bin.ts` passes, `bundled`, and exits with code 4 when it fails (it is
    loaded inside `main`, so the failure is reported as any other error of tep's);
  - the tests' `src/test.setup.ts` installs `complete()`, the superset; a test that runs tep's `main` passes it
    `complete` so the web's messages stay installed.
- The package installs nothing: its entry names `bundled` the default, read by a caller that installs none.
- A table built from the data is never a module-level constant: a constant is computed when its module is imported,
  before startup installs anything. It goes through `derived`, which also rebuilds it when another catalogue is
  installed. A table built from a domain reads it in its build, so it is built only once the domain is loaded.
- The one exception is the package's constants (`src/lib/index.ts`: `FIELDS`, `TYPING_MODES`, `SITE_PRESETS`...):
  they keep their names and values (decision 9), so they describe the bundled catalogue, built when the package
  loads. Everything the package's functions do reads the installed catalogue.

## Rules

`src/boundaries.test.ts` holds them:

- the catalogue imports only itself (its files and its JSON) and `zod`;
- it names no browser or Node global;
- the front ends reach it only through `src/lib/catalog.ts`, but for the source each installs (`shell.ts` in
  `src/main.tsx`, `web.ts` and `webDomains.ts` in `src/pages.ts`, `bundled.ts` in tep's `bin.ts` and `main.ts`);
- the web app's entry reaches `shell.json` alone by static imports: no page, no other data, no engine and no zod, and
  the whole list of files it does reach is pinned. Everything else comes by dynamic ones;
  tep and the package reach the base and their four domains, never the web's message files;
- only the swap manager, `src/lib/swaps.ts`, reads the swap data;
- in the browser bundle, `schema.ts` may take `zod`.

## Language hooks

Some English assumptions are algorithms, not data: the two-letter shape (first letter and last consonant, passing
over the language's vowels) and the order the rules-text reader reads in. They stay code, named by `language.json`'s
`hooks` id: the shape in `src/lib/language.ts`'s hooks object, the reader in `src/lib/ruleText.ts`'s `READERS` (in
`language.ts` it would close an import cycle through the sentence code). The schema's `LANGUAGE_HOOKS` lists the ids
the code has, `en` today, so a language cannot name hooks that do not exist. A language reuses `en`'s hooks with its
own data, or adds its own: code, reviewed like any other.

## Adding a language or a layout

Copy `languages/en/` (or `layouts/us-qwerty/`) to a folder of its own, translate or
re-map every file, and load it with `loadCatalog` in place of the bundled part, its domains with it (as files, or
loaders). The schema checks each file; the cross-checks in `load.ts` check the parts against each other. A language's
messages go in its own `messages/` folder, the web app's three included (`web.ts` loads the bundled language's). A language whose algorithms differ from
English needs hooks of its own (above). Picking a language or layout at runtime is not built yet (`docs/TODO.md`,
EP-29).
