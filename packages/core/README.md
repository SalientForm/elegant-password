# @salientform/elegant-passwords

Memorable passwords made from sentences, fitted to a site's rules and scored. The core of
[Elegant Passwords](https://github.com/SalientForm/elegant-password), the same engine its web app and its `tep`
command line run, as a library. ESM only, with type declarations; it uses no browser or Node global, so it runs in
both.

## Install

Not on npm yet. Build the tarball in a checkout of the repository and install it, or depend on the folder:

```sh
pnpm pack:package                     # packages/core/salientform-elegant-passwords-0.1.0.tgz
pnpm add ../elegant-passwords/packages/core/salientform-elegant-passwords-0.1.0.tgz
# or, in package.json: "@salientform/elegant-passwords": "file:../elegant-passwords/packages/core"
#                     (run pnpm build:package there first)
```

Its dependencies are `zod` and `yaml`, and `zxcvbn` for the `./zxcvbn` entry only.

## In brief

```ts
import { resolveConfig, generate, scorePassword } from '@salientform/elegant-passwords';

const resolved = resolveConfig({ version: 2, 'typing-mode': 'ten-finger', site: 'short-max-16' });
if (!resolved.ok) throw new Error(resolved.problems.map((p) => `${p.keys.join(', ')}: ${p.message}`).join('\n'));

const outcome = generate(resolved.settings);           // draws a made-up sentence, one password
if (outcome.ok) {
  const [s] = outcome.suggestions;
  console.log(`${s.password} ${s.hint} ${s.bits} ${s.readings.strength.value}`); // one string: a % in it is no format
  const again = generate(resolved.settings, { sentence: outcome.sentence, count: 3 }); // Refresh: keep the sentence
}
const own = generate(resolved.settings, { sentence: 'Sally eats sweets on Sundays' }); // the user's own sentence

scorePassword('5;W@vy;ztwrds;dr@w;rndr', '5 wavy stewards draw reindeer'); // cold, as a saved password reads
```

## The configuration

One object, the one `tep.yml` holds (less its `output` section), in the file's vocabulary: kebab-case keys and named
values. As JSON it is the same object, safe to store beside an item and resolve again later. Every key but `version`
may be left out and takes its default; `{ version: 2 }` is a whole configuration.

```yaml
version: 2
app-mode: sentences         # the only app mode so far
typing-mode: one-handed     # two-finger | ten-finger | one-handed | quick
site: short-max-16          # a site preset; rules below replace its values
rules:
  max-length: 20
  symbols: "!@#$%"
options:                    # or `preset`: the typing mode's own values
  strength: strong
sentence:                   # how every sentence is fitted to the rules
  shrink: vowels
```

A version 1 configuration (`tep`'s earlier files, with `mode` for the typing mode) still reads; `notes` says so.
Writing always gives version 2.

## The API

Everything below comes from the package's one entry. Values are plain data, safe to store and to send between
threads.

### Choices, to build a form

- `APP_MODES`, `TYPING_MODES`: each mode's `name` (as a configuration takes it), `label` and `description`.
- `SITE_PRESETS`: each preset's `name`, `label`, `note` and `rules` (every rule's value, by key).
- `STRENGTH_PRESETS`: each preset's `name` (`very-strong`), `label`, `bits` and `hint`.
- `FIELDS`: every `rules`, `options` and `sentence` key, with its `label`, `description`, `kind`, range or `choices`,
  and `default` (`rules.symbols` defaults to the core's allowed set).
- `DEFAULT_CONFIG` (`{ version: 2 }`) and `CONFIG_VERSION` (2).

### Reading and resolving

- `resolveConfig(config)` checks a configuration, layers it over its typing mode, site preset and the defaults, and
  checks the result. It gives `{ ok: true, settings, warnings, notes, changed }` or `{ ok: false, problems }`.
  - Every problem comes back at once, naming the keys at fault (`rules.max-length`) and why. Nothing is fixed to fit.
  - A warning (a strength target out of reach, an option the typing mode has no use for, rules no sentence is drawn
    to fit exactly) does not stop `ok`.
  - `changed` lists the `options` keys whose values differ from the typing mode's own, so a front end can mark the
    mode as changed.
  - `settings` is opaque: pass it to `generate`.
- `readRulesText(text)` reads pasted sign-up text ("8 to 20 characters, one symbol") as `rules` values in config keys,
  ready to merge into a configuration, with what it `understood` and what is `unsupported`.
- `configFromYaml(text)` reads `tep.yml` text: the configuration, or every problem with its line and key path. A file
  `tep config` wrote may have an `output` section, the command line's own: it is checked as `tep` checks it and left
  out of the configuration. `configToYaml(config)` writes a configuration, with comments, as `tep config` does.

### Generating

`generate(settings, { sentence?, count? })` makes `count` passwords (1 to 20, default 1). Every sentence goes through
one engine: it is fitted to the rules with every option, whoever wrote it.

- No `sentence`: a made-up sentence is drawn (the nearest one, with a warning, when none fits the rules exactly).
- A `DrawnSentence` from an earlier outcome: kept, for Refresh, and fitted to the rules as they are now. It survives a
  round trip through JSON.
- A string: the user's own sentence, or a drawn one they edited.

It gives `{ ok: true, sentence?, drawnBits?, suggestions, warnings }` or `{ ok: false, problem }`, and never throws
for the settings.

- `sentence` is the drawn sentence (its `text` to show), absent for the user's own.
- `drawnBits` is the exact figure for drawing the sentence, for an attacker who knows this tool and these settings,
  with the separator's draw when `separator` is `auto` (one symbol drawn for each password); absent for the user's own.
- Each suggestion has its `password`, its `hint` (the sentence to remember), its rule `checks`, its `readings`
  (Strength, Raw, Difficulty for the configuration's typing mode, Memorability: each a `value`, a colour `band` and a
  sentence) and its `bits`, counted from the password and hint, plus the separator's draw, for every sentence.

### Scoring a password already made

`scorePassword(password, hint, typingMode?)` reads a password from itself and its hint alone, so a saved password
reads the same in a year. Difficulty is for the typing mode given, `ten-finger` when left out. It throws a
`RangeError` for a typing mode that does not exist, and for a password or a hint over its limit.

### Limits on text

Text is taken up to the length the web app's fields hold, counted as a string's `length`; a hint up to the longest
`generate` returns, so a suggestion's own hint is never refused. Longer text is refused whole, never cut, before any
work is done on it.

| Text | Most | Past it |
| --- | --- | --- |
| A password to score | 128 | `scorePassword` throws a `RangeError` |
| A password for zxcvbn's reading | 128 | `zxcvbnReading` rejects with a `RangeError`, before the library loads |
| Its hint | 768: a sentence's 512, and up to 256 that fitting adds (a number, made-up nouns, padding) | `scorePassword` throws a `RangeError` |
| The user's own sentence | 512 | `generate` gives `{ ok: false, problem }` |
| Sign-up text | 2,000 | `readRulesText` reads none of it and says so in `unsupported` |
| `tep.yml` text | 64 KB | `configFromYaml` gives one problem |

### zxcvbn, on its own entry

```ts
import { zxcvbnReading } from '@salientform/elegant-passwords/zxcvbn';
const { label, crackTime } = await zxcvbnReading(password); // 'strong', 'centuries'
```

The zxcvbn library's reading of a password: its word and its crack time for an offline attack on a slow hash. The
library (about 400 KB gzipped) loads on the first call, so a caller that never shows the reading never loads it. A
password of more than 128 characters is refused, as `scorePassword` refuses it (Limits on text).

### The catalogue

The data the core reads (its word lists, grammar, swaps, keyboard layout, presets, scoring tables, limits, the
rules-text reader's vocabulary and every sentence it says) is a catalogue: a shared part, a keyboard layout and a
language, each a folder of JSON files checked by a schema. The package carries the bundled one, US QWERTY and English
with the core's, a configuration's and `tep`'s messages, every file loaded at once, and reads it unless the caller
installs another.

- `loadCatalog({ shared, layout, language }, domains)` checks each part's files (the `CatalogParts` type), then the
  parts against each other, and returns the `Catalog`, frozen. A part is `{ folder, files }` (`PartFiles`): the
  base, read by every call. The domains (`CatalogDomains`, by `DomainName`) are the language's further files: its
  common passwords (`commonPasswords`), its rules-text vocabulary (`ruleText`) and each message file but `core.json`
  (`messages.config`, `messages.cli`); each is given as its file, checked and installed with the base, or as a
  function that resolves to it, loaded and checked by `loadDomains(names)` before a call that reads it. A
  generation or a score reads `commonPasswords`, `readRulesText` reads `ruleText`, and a configuration's problems
  are `messages.config`'s. One that fails throws (or `loadDomains` rejects with) a `CatalogError` whose `problems`
  (`CatalogProblem`) name each file and path: `languages/en/language.json at locale`.
- `useCatalog(catalog)` installs it; everything called after reads it.
- The constants (`APP_MODES`, `TYPING_MODES`, `SITE_PRESETS`, `STRENGTH_PRESETS`, `FIELDS`, `DEFAULT_CONFIG`) keep
  their names and values: they describe the bundled catalogue, read when the package loads. The functions read the
  installed one.

What each file holds, and how to write a language or a layout, is in the repository's `src/catalog/README.md`.

## Versions

`0.1.0` first; `1.0.0` once Dossier's password dialog runs on it; then semver, where a change to anything above is a
major version. The configuration's own `version` is separate: a key added keeps it, a key removed or renamed moves it,
and earlier versions still read.

MIT licence.
