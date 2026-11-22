---
title: tep, the command line
status: live
summary: The same passwords in a terminal; tep g generates them from a config file and flags, and tep config writes the config through a few questions.
sources: ['src/cli/**', scripts/linkCli.mjs, tsdown.config.ts]
---

Reached from a terminal on Linux or macOS, once `pnpm link:cli` has built `dist-cli/tep.mjs` and linked it onto the
PATH (or with `pnpm tep` from the project).

## What it does

- `tep g` generates passwords from the defaults, a config file (`./tep.yml` or `-c`) and flags, and prints a table
  with the badges, the passwords alone when piped, or JSON; `--explain` adds the card's "Why?", `--copy` copies one.
- `tep config` asks the typing mode, the site's rules, the options and the output, then shows every answer to change
  or save.
- `tep uninstall` takes `tep` off the PATH, after asking.

## Edges

Settings that contradict each other make no passwords (exit 3) and nothing is quietly fixed; every message says where
each value came from. Its own sentence is read from stdin or a hidden prompt, never from an argument.
