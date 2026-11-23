---
title: tep, the command line
status: live
summary: The command line, which generates passwords from the same core as the web app, configured by flags, a config file or a wizard.
sources: ['src/cli/*.ts', 'src/lib/*.ts', 'src/lib/config/*.ts', tsdown.config.ts, scripts/linkCli.mjs]
---

Reached from a terminal: `pnpm build:cli` builds `dist-cli/tep.mjs`, and `pnpm link:cli` links it as `tep`. It has no
route in the web app.

## What it does

`tep g` generates passwords (a table at a terminal, the passwords alone when piped, or JSON), `tep config` writes a
config file through a wizard, and `tep uninstall` removes the link. Settings are layered from the defaults, the config
file (`./tep.yml` or `-c <file>`) and the flags, and every message names where a value came from.

## Edges

It never fixes contradicting settings quietly: it names them and exits. `tep` is not published to npm.
