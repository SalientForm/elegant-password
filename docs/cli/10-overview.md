---
title: Overview
order: 10
summary: What tep is, how to install it, its commands and its exit codes.
---

`tep` is the elegant passwords generator on the command line (Linux and macOS). It runs on the same shared core as the
web app, so a password from `tep` is made and scored exactly as the app would make and score it.

## Installing

`tep` needs Node 24 and pnpm (`corepack enable pnpm` provides pnpm). From nothing:

```sh
git clone https://github.com/SalientForm/elegant-password.git && cd elegant-password && pnpm link:cli
```

In a checkout you already have, `pnpm link:cli` is the one command: it installs the dependencies if they are missing or
out of date, builds `dist-cli/tep.mjs` (one file, needing only Node 24) and links `~/.local/bin/tep` to it.

- `TEP_BIN_DIR=<dir> pnpm link:cli` links from another directory on your PATH instead, and says if that directory is
  not on the PATH or another `tep` comes first.
- The link follows the file, so `pnpm build:cli` after a change needs no relinking.
- Without the link, run `pnpm tep g …` from the project.
- Not `pnpm link`: from pnpm 10 on it adds the directory to the project's dependencies, which puts `node_modules` out of
  step with the lockfile. If that happened, undo it with
  `git checkout -- package.json pnpm-lock.yaml && rm -f pnpm-workspace.yaml && pnpm install`.

To take it off the PATH: [`tep uninstall`](40-uninstall.md) (lists the links and asks first), or `pnpm unlink:cli`, which
removes just the link `pnpm link:cli` made, without asking.

## Commands

| Command | What it does |
| --- | --- |
| `tep g [flags]` | Generate passwords (also `tep generate`). See [Generate](20-generate.md). |
| `tep config [file]` | Answer a few questions and write a config file (default `./tep.yml`). See [Config](30-config.md). |
| `tep uninstall` | Take tep off your PATH, after asking. See [Uninstall](40-uninstall.md). |
| `tep help [command]` | Help for a command. |
| `tep --version` | The version. |

## Examples

```sh
tep g                                   # with ./tep.yml if there is one, else the defaults
tep g --site short-max-16 --typing-mode two-finger
tep g -c bank.yml -n 3
tep g --rules "8-20 characters, at least one number" --format json
tep g --sentence - < sentence.txt
tep config bank.yml
```

## Messages

Settings that contradict each other make no passwords, and nothing is quietly fixed. Every message says what is wrong,
where each value came from (a flag, a file and line, a preset) and how to fix it, with the value that would work where
the engine can find it. A strength the rules cannot reach is a warning, as in the app, and so are rules no drawn
sentence fits: tep draws the nearest and fits it. When even that cannot be made short enough, the error lists the single
changes that would make passwords, each tried first ("Set the separator to none (--separator)").

## Exit codes

| Code | Meaning |
| --- | --- |
| 0 | Passwords printed, or the config saved (or the wizard quit with `q` or Esc). |
| 1 | A bug: the engine failed in a way no setting explains; or the clipboard tool failed, or a link `tep uninstall` could not remove. |
| 2 | The command line: an unknown flag, a bad value, an unknown preset, flags that contradict each other, no terminal for `tep config` or for `tep uninstall` without `--yes`, no clipboard tool. |
| 3 | Settings that contradict each other, or a sentence that cannot be made to fit. |
| 4 | A config file that cannot be read or is not valid. |
| 130 | Interrupted (Ctrl+C). |
