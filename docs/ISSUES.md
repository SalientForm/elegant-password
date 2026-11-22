# Issues

Reviewed: 2026-11-22

Known problems and limits in what exists today. Each says how to work around it and what would fix it; an issue is
deleted once it is fixed. Ideas and planned work are not issues: they belong in [TODO.md](TODO.md) and
[ROADMAP.md](ROADMAP.md), each linked.

## My list is not stored on the shared GitHub Pages origin

- **Area:** app
- **Found:** 2026-10-20
- **Workaround:** Give the app a domain of its own (`PAGES_DOMAIN`, the README's "Deploy"), or run it locally.
- **Fix:** EP-13

The app is published at `salientform.github.io/elegant-password/`, an origin every Pages site of the organisation
shares and can read the storage of. There My list and the current batch stay in memory for the visit and are gone on
reload (`src/state/origin.ts`); only the settings are stored.

## The built app cannot refuse to be framed before its script runs

- **Area:** app
- **Found:** 2026-10-22
- **Workaround:** The built app, put in a frame, mounts nothing and shows a link that opens it in a tab of its own (`src/frameGuard.ts`).
- **Fix:** EP-13

GitHub Pages sends no headers the app can set, so its Content-Security-Policy is a meta tag, which cannot carry
`frame-ancestors`. Another site can still frame the page; only the start-up check stops it showing there.

## The clipboard is never cleared after a copy

- **Area:** app, cli
- **Found:** 2026-10-22
- **Workaround:** Copy something else after pasting the password, and clear clipboard history by hand.
- **Fix:** EP-7

Neither the Copy buttons nor `tep --copy` clear the clipboard, so a copied password stays there, and in clipboard
history or sync, until something replaces it.

## Difficulty is scored for a physical QWERTY keyboard only

- **Area:** core
- **Found:** 2026-10-20
- **Workaround:** —
- **Fix:** EP-12

The typing model assumes QWERTY on a physical keyboard. The typing test reads a soft keyboard's typing, but the
difficulty it reports there is not claimed to be reliable, and other layouts are not modelled.

## `pnpm link` instead of `pnpm link:cli` puts the install out of step

- **Area:** cli
- **Found:** 2026-10-20
- **Workaround:** Undo it as the README's "Command line" section says, then use `pnpm link:cli`.
- **Fix:** —

From pnpm 10 on, `pnpm link` takes a directory and adds it to this project's dependencies, which puts
`node_modules` out of step with the lockfile, so every later `pnpm` script stops to reinstall.

## The workspace's Features area lists no tests

- **Area:** repo
- **Found:** 2026-11-22
- **Workaround:** The Tests page says why; `pnpm test` and `pnpm test:e2e` still run every test.
- **Fix:** —

Workspace Wayfinder's test inventory parses test files with TypeScript 5's compiler API. This repository is on
TypeScript 7, whose package has none, and the kit loads the one package named `typescript`, so the Features area's
tests are a placeholder until the kit reads tests without it.
