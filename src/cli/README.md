# The tep command line

`tep` makes the same passwords in a terminal (Linux and macOS), through the same shared core as the web app: a
password from `tep` is made and scored exactly as the app would make and score it.

This page covers installing it, how it behaves and how its code is laid out. Every flag of every command is in the CLI
pages: [overview](../../docs/cli/10-overview.md), [`tep g`](../../docs/cli/20-generate.md),
[`tep config`](../../docs/cli/30-config.md) and [`tep uninstall`](../../docs/cli/40-uninstall.md).

## Install

Set it up from nothing with one command (needs Node 24 and pnpm, which `corepack enable pnpm` provides):

```sh
git clone https://github.com/SalientForm/elegant-password.git && cd elegant-password && pnpm link:cli
```

`pnpm link:cli` is the one command in a checkout you already have, too:

- pnpm installs the dependencies first if they are missing or out of date;
- it builds `dist-cli/tep.mjs` (one file, needs only Node 24);
- it links `~/.local/bin/tep` to it.

The link follows the file, so `pnpm build:cli` after a change needs no relinking.

| Command | What it does |
| --- | --- |
| `TEP_BIN_DIR=<dir> pnpm link:cli` | links from another directory on your PATH instead; says if that directory is not on the PATH or another `tep` comes first |
| `tep uninstall` | lists the links to a built `tep` it finds (in `$TEP_BIN_DIR`, `~/.local/bin` and on the PATH) and removes them once you say yes (`--yes` skips the question); the checkout stays, so delete it to remove the rest |
| `pnpm unlink:cli` | removes just the link `pnpm link:cli` made, without asking |
| `pnpm tep g …` | runs it from the project, without the link |

**Not `pnpm link`.** From pnpm 10 on, it takes a directory and adds it to this project's dependencies, which puts
`node_modules` out of step with the lockfile, so every later `pnpm` script stops to reinstall. If that happened, undo
it with:

```sh
git checkout -- package.json pnpm-lock.yaml && rm -f pnpm-workspace.yaml && pnpm install
```

## Examples

```sh
tep g                        # ./tep.yml if there is one, else the defaults
tep g --site short-max-16 --typing-mode two-finger -n 3
tep g --rules "8-20 characters, at least one number" --format json
tep g --sentence - < sentence.txt
tep config bank.yml          # a few questions, then tep g -c bank.yml
tep uninstall                # takes tep off the PATH, after asking
```

## Behaviour

- **Settings** come from the defaults, then a config file (`./tep.yml`, or `-c`), then flags:
  - a site preset;
  - the site's rules, or their wording with `--rules`, read as the web app reads a paste, up to the same 2,000
    characters;
  - a typing mode, which fills in the options that suit it;
  - any option by hand.

  `tep help g` lists every flag.
- **No contradictions.** Settings that contradict each other make no passwords (exit 3), and nothing is quietly
  fixed.
  - Every message says what is wrong, where each value came from (a flag, a file and line, a preset), and how to fix
    it, with the value that would work where the engine can find it.
  - A strength the rules cannot reach is a warning, as in the app, and so are rules no drawn sentence fits: tep draws
    the nearest and fits it.
  - When even that cannot be made short enough, the error lists the single changes that would make passwords, each
    tried first ("Set the separator to none (--separator)", "Raise the maximum length to 11 (--max-length)"). The web
    app lists them under its error, and the `tep config` review shows them by line and does not save until one is
    made.
- **Output.**
  - At a terminal: a table with the Strength, Raw, Difficulty and Memorability badges and the session's bits.
  - Piped: the passwords alone.
  - `--format json`: JSON.
  - `--explain` adds the card's "Why?"; `--copy` uses the platform's clipboard tool.
- **Which config file** the settings came from is always said: the table's first line, a `config` object in the JSON,
  and a note on stderr when the output is piped (`--quiet` hides the note).
- **Your own sentence** is read from stdin or typed at a hidden prompt (`--sentence -`), never taken as an argument,
  where shell history and `ps` would keep it. The sentence options (`--shrink`, `--padding` and the rest) fit every
  sentence, so they work with or without it.
- **`tep config`** asks the typing mode, the site's rules (a preset, pasted wording, or each rule), the options and
  the output, then shows every answer with a line number to change or save.
  - Each question only offers what fits the answers before it.
  - A choice ruled out is shown with the answer that rules it out.
  - A choice no sentence can be drawn for is offered with a warning.
  - A pasted rule the wizard cannot keep is named as it is dropped and listed on the review.
- **Esc means back** in `tep config`: from a line back to the review with the line unchanged, and out of the review
  without saving. Ctrl+C always stops, writing nothing.

## Exit codes

| Code | Meaning |
| --- | --- |
| 0 | done |
| 1 | a bug, a failed clipboard tool or a link that could not be removed |
| 2 | the command line |
| 3 | a contradiction |
| 4 | a config file |
| 130 | interrupted |

The decisions behind it are in [docs/decisions.md](../../docs/decisions.md), "The command line".

## Files

Imports only the shared core, Node, `yaml`, `zod` and `@clack/prompts`.

Every word tep prints is a message in the catalogue (`src/catalog/languages/en/messages/cli.json`, ids `cli.*`),
formatted with `plain` from `src/lib/messages.ts`: no tags reach a terminal. Help, the review screen and the config
file's comments keep their layout in the code (columns, padding, the example config's YAML) and take each paragraph,
cell or comment from a message. Counts in messages are plurals (`{n, plural, ...}`), or the core's `countWords`. Two
texts stay English in `main.ts`: the error when the catalogue fails its check, which has no catalogue to read, and
the last-resort report of a bug, which must not depend on reading one.

- `fields.ts`: every setting once (flag, config key, label, values), the flags that are not settings, and the config
  file's model and text with tep's output section; the names and "did you mean" are the core's
  (`src/lib/config/fields.ts`). tep's own defaults, the count at a terminal (5) and piped (1), are the catalogue's
  (`cli` in `src/catalog/shared/presets.json`), as are the values in examples of flags (`flags.ts`)
- `resolve.ts`: settings layered from defaults, file and flags, each with where it came from and how to change it
- `messages.ts`, `errors.ts`: contradictions and warnings worded with sources and fixes; the exit codes, what each
  means (`exitMeanings()`, for help and the CLI prompt) and the one error type
- `config.ts`: the config file, read with every problem and its line, written atomically, and `tep config` itself;
  its format and version are the core's (`src/lib/config/`)
- `flags.ts`, `generate.ts`, `output.ts`, `clipboard.ts`, `clipboardTools.ts`: `tep g` (its flags and the small
  commands' parser, the output formats and how errors and notes print, the clipboard)
- `constraints.ts`, `wizard.ts`, `prompter.ts`: `tep config`'s questions (what each may offer, asking and the
  review, the real prompts); the order the rules are asked in and the loosest values an unanswered question is
  checked with are the catalogue's (`cli.wizard` in `presets.json`)
- `uninstall.ts`, `tepLink.ts`: `tep uninstall`, and what a link to a built tep is (shared with `scripts/linkCli.mjs`)
- `main.ts`, `bin.ts`, `help.ts`, `io.ts`: the command table, the executable, help (`overview()`, `generateHelp()`,
  `configHelp()`, `uninstallHelp()`), and the terminal behind an
  interface, with wrapping for its boxes (`testing.ts` fakes it). `main` installs the catalogue (`src/catalog/`; the
  bundled one, `bundled`, which `bin.ts` passes, with the core's, a configuration's and tep's messages)
  before anything runs; one that fails its check exits with code 4, naming each file and path
