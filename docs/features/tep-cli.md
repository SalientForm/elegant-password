---
title: tep CLI
status: live
summary: tep makes the same passwords in a terminal through the same core, as a table, the passwords alone or JSON, and writes a config file from a few questions.
sources: ['src/cli/**', src/catalog/languages/en/messages/cli.json, src/lib/choices.ts, scripts/linkCli.mjs, tsdown.config.ts]
readmes: [src/cli/README.md]
tests: [scripts/linkCli.test.mjs]
---

The same passwords for people who live in a terminal.

## Why it exists

Developers and administrators create passwords while working in a shell: a database account, a service login, a
server. Leaving the terminal for a browser tab breaks that work, and a script cannot click a button at all.

## What the user wants from it

- A password from one short command, made and scored exactly as the web app would.
- To save a site's rules once and reuse them every time that site needs a new password.
- Output a script can read, and clear exit codes when something is wrong.
- Their own sentence never to end up in shell history.
- Messages that say what is wrong, where the setting came from and how to fix it.

## What using it is like

Run `tep g` and a table of passwords appears with their scores; pipe it and only the passwords come out. `tep config`
asks a few questions and saves the answers, offering only the choices that fit what was already answered. When two
settings contradict each other it makes nothing and says which to change. Each command has its own page in `docs/cli/`.
