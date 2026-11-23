---
title: tep, the command line
status: live
summary: The same passwords in a terminal through the same core, with tep g, tep config and tep uninstall.
sources: [src/cli/*.ts, src/lib/config/*.ts]
---

Reached from a terminal: `pnpm link:cli` builds `dist-cli/tep.mjs` and links it onto the PATH; `pnpm tep g` runs it
from a checkout. It has no route.

## What it does

`tep g` generates passwords from the defaults, a config file (`./tep.yml` or `-c`) and flags, as a table, the
passwords alone when piped, or JSON. `tep config` asks the typing mode, the site's rules, the options and the output,
then writes a config file. `tep uninstall` removes the links to a built `tep`. Contradictory settings make no password
and name what is wrong and where each value came from.

## Edges

Linux and macOS only; not published to npm.
