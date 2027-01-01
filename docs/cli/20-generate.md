---
title: Generate
order: 20
summary: tep g makes passwords from the defaults, a config file and its flags, and prints them as a table, plain text or JSON.
command: tep g
---

```sh
tep g [flags]        # also: tep generate
```

## Where the settings come from

Settings come from the defaults, then the config file, then the flags, each layer over the one before:

1. **The defaults**: the typical-site rules (12 to 32 characters, an uppercase letter, a digit and a symbol from
   `!@#$%^&*-_.,?;`, spaces allowed) and the ten-finger typing mode.
2. **The config file**: `./tep.yml` in the current directory if there is one, or the file `-c` names. `--no-config`
   reads none, not even `./tep.yml`. A file named by `-c` that does not exist is an error (exit 4). See
   [Config](30-config.md) for the format.
3. **The flags** below.

Which config file was read is always said: on the table's first line (`Config: tep.yml (/abs/path/tep.yml)`, or
`Config: none (…)` with the reason), as a `config` object in the JSON, and as a note on stderr when the output is piped
(`--quiet` hides the note).

A typing mode fills in the options that suit it; options set by hand (in the file or by a flag) go over it, and a
typing mode given as a flag replaces the file's own options, as picking a mode does in the web app.

## Flags

| Flag | Short | Value | What it does |
| --- | --- | --- | --- |
| `--config` | `-c` | `<file>` | Read settings from this config file instead of `./tep.yml`. |
| `--no-config` | | | Read no config file, not even `./tep.yml`. |
| `--typing-mode` | `-m` | `two-finger`, `ten-finger`, `one-handed`, `quick` | Typing mode; fills in the options that suit it. Default `ten-finger`. |
| `--site` | `-s` | `typical-site`, `no-spaces`, `no-symbols`, `short-max-16`, `8-20-few-symbols`, `nist-passphrase` | Site rules preset. |
| `--rules` | | `<text>` | The site's rules as written on its sign-up form (`"8-20 characters, one number"`), at most 2000 characters. |
| `--sentence` | | `-` | Use your own sentence, read from stdin, or typed at a hidden prompt at a terminal. |
| `--format` | `-f` | `table`, `plain`, `json` | Output format. Default `table` at a terminal, `plain` (passwords only) when piped. |
| `--copy` | | | Also copy the first password to the clipboard. |
| `--explain` | | | Say why each password is what it is: words, swaps, rules met. |
| `--no-color` | | | No colour (also when `NO_COLOR` is set or output is not a terminal). |
| `--quiet` | `-q` | | No warnings or notes on stderr. |
| `--help` | `-h` | | The help. |

### The site's rules

In a config file these are `rules.<name>`.

| Flag | Value | What it does |
| --- | --- | --- |
| `--min-length` | 1-128 | Shortest password the site accepts. |
| `--max-length` | 1-128 | Longest password the site accepts. |
| `--min-uppercase` | 0-8 | Uppercase letters the site requires. |
| `--min-lowercase` | 0-8 | Lowercase letters the site requires. |
| `--min-digits` | 0-4 | Digits the site requires. |
| `--min-symbols` | 0-8 | Symbols the site requires. |
| `--symbols` | `<symbols>` | Symbols the site accepts, as one string; empty for none. |
| `--spaces`, `--no-spaces` | | Whether the site accepts spaces. |

### How passwords are made

`--typing-mode` fills these in; in a config file they are `options.<name>`.

| Flag | Value | What it does |
| --- | --- | --- |
| `--strength` | `minimal`, `everyday`, `strong`, `very-strong`, `master-password`, or bits (0-256) | Target strength. The presets are 4, 40, 50, 60 and 72 bits. |
| `--shortest`, `--no-shortest` | | Shortest that meets the target. |
| `--comfort` | `strict`, `balanced`, `relaxed` | Typing comfort: which share of words to use. |
| `--avoid-pinky`, `--no-avoid-pinky` | | Avoid pinky stretches. |
| `--shift-reach`, `--no-shift-reach` | | Keep Shift within reach. |
| `--ease-swaps`, `--no-ease-swaps` | | Ease awkward words with deliberate swaps. |
| `--separator` | `auto`, `space`, `none`, or one allowed symbol | Between words. `auto` draws one symbol for each password. |
| `--number`, `--no-number` | | Include a number even when digits are not required. |
| `--swaps` | 0-3 | Minimum swaps per password. |
| `--initials` | 0-3 | Words typed as one capital letter. |
| `--two-letter` | 0-3 | Words typed as two letters. |
| `--made-up` | 0-3 | Nouns replaced by made-up key rolls. |
| `--glue`, `--no-glue` | | Attach numbers and small-word initials to the next word. |

### Fitting the sentence

These fit every sentence, drawn or your own; in a config file they are `sentence.<name>`.

| Flag | Value | What it does |
| --- | --- | --- |
| `--shrink` | `none` (or `keep`), `vowels`, `ends` | How long words are shrunk. With `none`, words stay whole unless the target length needs them shorter. |
| `--shrink-from` | 2-20 | Shrink words of this many letters or more. |
| `--target-length` | a number, or `none` (or `max`) | Compress toward this many characters, or toward the maximum length. |
| `--drop`, `--no-drop` | | Words may be dropped to fit. |
| `--small-initials`, `--no-small-initials` | | Small words ("for", "the") become one capital letter. |
| `--padding`, `--no-padding` | | Pad a sentence under the minimum length. |
| `--length-tag` | `total`, `factor`, `none` | The tag that ends padding. |

### Output

In a config file these are `output.<name>`.

| Flag | Short | Value | What it does |
| --- | --- | --- | --- |
| `--count` | `-n` | 1-20 | How many passwords. Default 5 at a terminal, 1 when piped. |
| `--sort` | | `memorability`, `difficulty`, `strength` | Order: most memorable first, easiest to type first (the default), or strongest first. |

A value that starts with a dash is joined with `=`: `--symbols=-_.`.

## The site's rules as text

`--rules` reads the rules as the web app reads a paste, up to the same 2,000 characters. A rules text is never applied
cut down: one longer than the limit, one with a rule tep cannot keep, or one with nothing tep understands is refused
whole, and no passwords are made.

## Your own sentence

`--sentence -` reads one sentence, on one line, from stdin (`tep g --sentence - < sentence.txt`), or asks for it at a
hidden prompt when stdin is a terminal. It is never taken as an argument, where shell history and `ps` would keep it.
More than one line, nothing at all, or a sentence over the length limit is a command-line error (exit 2).

## Output

- **`table`** (the default at a terminal): the config line, then each password with its Strength, Raw, Difficulty and
  Memorability badges, coloured by band, and the session's bits, marked when below the strength target; its hint on the
  line under it. `--explain` adds the card's "Why?": the words, the steps, the swaps, why it is fast to type, and each
  rule met or not.
- **`plain`** (the default when piped): the passwords alone, one per line.
- **`json`**: `mode` (`generated` or `sentence`), `typingMode`, `separators` (what `auto` draws each password's from,
  or the one separator), `sort`, `config`, `warnings`, and `suggestions`, each with `password`, `hint`, `separator`,
  `strength`, `raw`, `bits`, `belowTarget`, `difficulty`,
  `difficultyLabel`, `memorability` and `readings`. With `--explain`, a `plan` (for drawn sentences) and each
  suggestion's `explain` lines.

## The clipboard

`--copy` copies the first password with the platform's own tool: `pbcopy` on macOS; on Linux `wl-copy` under Wayland,
`xclip` or `xsel` under X11, and `clip.exe` under WSL. No tool found is an error that names the ones tried (exit 2); a
tool that fails is exit 1. Without one, pipe instead: `tep g | wl-copy`.
