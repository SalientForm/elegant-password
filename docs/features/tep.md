---
title: tep, the command line
status: live
summary: Generates and explains passwords from the terminal with the same engine, from flags or a tep.yml written by its wizard.
sources: [src/cli/**, src/lib/**]
---

Reached from a terminal: `pnpm build:cli` builds `dist-cli/tep.mjs`, `pnpm tep` runs it and `pnpm link:cli` puts it on
the PATH. It has no route in the web app.

## What it does

`tep g` generates passwords with the web app's engine, from defaults, a `./tep.yml` config and flags, each setting
with where it came from; it prints, explains or copies them. `tep config` is a wizard that writes the config, and
`tep uninstall` removes a linked build. It reaches the engine only through the calls the web app makes
(`src/boundaries.test.ts`).

## Edges

Contradictory settings exit 3 and a bad config file exits 4, naming the file, line and key. The decisions taken with
low confidence are TODO EP-6.
