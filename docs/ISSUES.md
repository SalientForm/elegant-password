# Issues

Reviewed: 2026-11-22

Known problems and limits in what exists today. Each says how to work around it and what would fix it; an issue is
deleted once it is fixed. Ideas and planned work are not issues: they belong in [TODO.md](TODO.md) and
[ROADMAP.md](ROADMAP.md), each linked.

## My list is not kept on GitHub Pages

- **Area:** app
- **Found:** 2026-10-20
- **Workaround:** run the app locally (`pnpm dev`), where My list and the current batch are stored, or keep the list elsewhere.
- **Fix:** a domain of its own: set `PAGES_DOMAIN` (README, "Deploy"); then EP-13 for an encrypted list.

The deployed app is on `salientform.github.io`, an origin every Pages site of the organisation shares, so it keeps My
list and the current batch in memory for the visit only (`src/state/origin.ts`); a reload there loses them.

## The deployed page cannot refuse to be framed before it runs

- **Area:** app
- **Found:** 2026-10-22
- **Workaround:** the built app, put in a frame, mounts nothing and shows a link that opens it in a tab of its own (`src/frameGuard.ts`).
- **Fix:** EP-13: a host that sends `Content-Security-Policy: frame-ancestors 'none'` as a header.

GitHub Pages sends no headers the app can set, so its Content-Security-Policy is a meta tag, which cannot stop another
site framing the page.

## A copied password stays on the clipboard

- **Area:** cli
- **Found:** 2026-10-22
- **Workaround:** copy something else, or clear the clipboard history, after pasting the password.
- **Fix:** EP-7

Neither the web app's Copy button nor `tep --copy` clears the clipboard, so clipboard history and sync keep the
password until something replaces it (audit L16).

## Difficulty is scored for a physical QWERTY keyboard

- **Area:** core
- **Found:** 2026-10-20
- **Workaround:** —
- **Fix:** EP-12

The typing model assumes QWERTY on a physical keyboard. The typing test reads a soft keyboard's typing, but difficulty
is not claimed to be reliable on a phone or on another layout.

## `tep` runs on Linux and macOS only

- **Area:** cli
- **Found:** 2026-10-20
- **Workaround:** run it under WSL on Windows.
- **Fix:** —

`tep` and `pnpm link:cli` target Linux and macOS (README, "Command line"); Windows is not supported.
