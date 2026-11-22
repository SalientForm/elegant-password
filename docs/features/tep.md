---
title: tep, the command line
status: live
summary: The same passwords and scores in a terminal, through the same core as the web app; tep g generates, tep config writes a config file.
sources: [src/cli/**, src/lib/**, scripts/linkCli.mjs, tsdown.config.ts]
---

Reached from a terminal: `pnpm link:cli` builds `dist-cli/tep.mjs` and links `~/.local/bin/tep` to it; `pnpm tep g`
runs it from the checkout.

## What it does

- `tep g` makes passwords from the defaults, a config file (`./tep.yml` or `-c`) and flags, a site preset, pasted rule
  wording and a typing mode, and prints a table, the passwords alone when piped, or JSON (`src/cli/generate.ts`,
  `src/cli/output.ts`).
- `tep config` asks a few questions, each offering only what fits the answers before it, and writes the config file
  (`src/cli/wizard.ts`, `src/cli/configCommand.ts`).
- `tep uninstall` removes the links to a built `tep` (`src/cli/uninstall.ts`).

## Edges

Settings that contradict each other make no passwords (exit 3), and every message says where each value came from.
Your own sentence is read from stdin or a hidden prompt, never an argument. Linux and macOS only.
