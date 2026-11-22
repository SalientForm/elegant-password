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

At https://salientform.github.io/elegant-password/ every site of the organisation shares the origin's storage, so the
app keeps My list and the current batch in memory for the visit only (`src/state/origin.ts`); they are gone when the
tab closes.

## The deployed app cannot refuse a frame before it runs

- **Area:** app
- **Found:** 2026-10-22
- **Workaround:** The built app checks at start-up whether it is framed and then mounts nothing, showing a link that opens it in a tab of its own (`src/frameGuard.ts`).
- **Fix:** EP-13

GitHub Pages sends no headers the app can set, and a Content-Security-Policy meta tag cannot carry `frame-ancestors`,
so another page can frame the app; only the start-up check stops it showing there.

## A copied password stays on the clipboard

- **Area:** app, cli
- **Found:** 2026-10-22
- **Workaround:** Copy something else, or clear the clipboard by hand, after pasting the password.
- **Fix:** EP-7

Neither the Copy button nor `tep --copy` clears the clipboard, so clipboard history, sync or a later paste can reach
the password (accepted for now, audit L16, `docs/decisions.md`).

## Difficulty is scored for a physical QWERTY keyboard only

- **Area:** core
- **Found:** 2026-10-20
- **Workaround:** —
- **Fix:** EP-12

The typing model assumes QWERTY on a physical keyboard. The typing test reads a soft keyboard's typing, but its
difficulty figures are not claimed to be reliable on a phone, and other layouts are not modelled.

## Strength can read below a card's bits

- **Area:** core
- **Found:** 2026-10-22
- **Workaround:** —
- **Fix:** EP-9

With "shortest" on, or with made-up nouns that contain a vowel, Strength can read below the bits shown on a card
(84 % of Minimal-quick cards with two made-up nouns; 16.5 % of ten-finger cards with two), though never below the
plan's exact figure (`docs/decisions.md`, Scoring).
