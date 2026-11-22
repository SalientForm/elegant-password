---
title: The tep command line
status: live
summary: The same passwords in a terminal, made and scored by the shared core, with config files and a wizard.
sources: [src/cli/*.ts, scripts/linkCli.mjs, tsdown.config.ts]
---

Not a page: `tep`, built by `pnpm build:cli` and linked onto the PATH by `pnpm link:cli` (Linux and macOS).

## What it does

`tep g` makes passwords from the defaults, then a config file (`./tep.yml` or `-c`), then flags, and prints a table
with the badges at a terminal, the passwords alone when piped, or JSON. `tep config` asks a few questions and writes a
config file; `tep uninstall` removes the links to a built `tep`. Settings that contradict each other make no
passwords, and every message says what is wrong, where each value came from and how to fix it.

## Edges

A reader's own sentence is read from stdin or a hidden prompt, never taken as an argument. `--copy` uses the
platform's clipboard tool and never clears it.
