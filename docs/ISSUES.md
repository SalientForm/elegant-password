# Issues

Reviewed: 2026-11-23

Known problems and limits in what exists today. Each says how to work around it and what would fix it; an issue is
deleted once it is fixed. Ideas and planned work are not issues: they belong in [TODO.md](TODO.md) and
[ROADMAP.md](ROADMAP.md), each linked.

## My list is not stored on the shared GitHub Pages origin

- **Area:** app
- **Found:** 2026-10-20
- **Workaround:** use the app on its own origin: a local server (`pnpm dev`), or a domain of its own (`PAGES_DOMAIN`, the README's "Deploy").
- **Fix:** EP-23

At https://salientform.github.io/elegant-password/ every site of the organisation can read the same storage, so My
list and the current batch stay in memory for the visit and are gone on reload (`src/state/origin.ts`). Settings are
stored everywhere.

## The built app cannot refuse a frame before its script runs

- **Area:** app
- **Found:** 2026-10-22
- **Workaround:** the built app, put in a frame, mounts nothing and shows a link that opens it in a tab of its own (`src/frameGuard.ts`).
- **Fix:** EP-23

GitHub Pages sends no headers the app can set, so its Content-Security-Policy is a meta tag (`build/csp.ts`), which
cannot carry `frame-ancestors`.

## The clipboard keeps a copied password

- **Area:** app
- **Found:** 2026-10-22
- **Workaround:** copy something else after pasting the password, and clear clipboard history where the system keeps one.
- **Fix:** EP-17

Neither the Copy buttons nor `tep --copy` clear the clipboard, so a copied password can reach clipboard history, sync
to other devices, or be pasted by mistake later (`docs/decisions.md`, audit L16).

## Difficulty is scored for a physical QWERTY keyboard only

- **Area:** core
- **Found:** 2026-11-03
- **Workaround:** —
- **Fix:** EP-22

The typing model assumes QWERTY on a physical keyboard. The typing test reads a soft keyboard's typing, but its
difficulty figures on a phone are not claimed to be reliable, and other layouts are not modelled.

## Strength can read below a card's bits

- **Area:** core
- **Found:** 2026-10-22
- **Workaround:** —
- **Fix:** EP-19

With "shortest" on, a card's bits ignore the length window and can read above the plan's exact figure, and made-up
nouns with a vowel still read as English letters, so Strength reads below the bits on some cards (the figures are in
`docs/decisions.md`, Scoring).

## `pnpm link` breaks the install

- **Area:** cli
- **Found:** 2026-10-20
- **Workaround:** use `pnpm link:cli`; if `pnpm link` was run, `git checkout -- package.json pnpm-lock.yaml && pnpm install` (the README's "Command line").
- **Fix:** —

From pnpm 10 on, `pnpm link` takes a directory and adds it to this project's dependencies, which puts `node_modules`
out of step with the lockfile, so every later `pnpm` script stops to reinstall.

## `tep` runs on Linux and macOS only

- **Area:** cli
- **Found:** 2026-10-20
- **Workaround:** run the web app instead, or `tep` under WSL.
- **Fix:** —

The README's "Command line" names Linux and macOS: `pnpm link:cli` links `~/.local/bin/tep`, and `tep --copy` knows
the clipboard tools of macOS, Wayland, X11 and WSL only (`src/cli/clipboardTools.ts`).
