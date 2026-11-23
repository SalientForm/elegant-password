# Issues

Reviewed: 2026-11-23

Known problems and limits in what exists today. Each says how to work around it and what would fix it; an issue is
deleted once it is fixed. Ideas and planned work are not issues: they belong in [TODO.md](TODO.md) and
[ROADMAP.md](ROADMAP.md), each linked.

## My list is not kept on GitHub Pages' shared origin

- **Area:** app
- **Found:** 2026-10-20
- **Workaround:** run the app locally, or set `PAGES_DOMAIN` so it builds for a domain of its own (README, "Deploy").
- **Fix:** EP-13

At https://salientform.github.io/elegant-password/ every site of the organisation can read the same storage, so My
list and the current batch stay in memory for the visit and are gone on reload (`src/state/origin.ts`). Where they are
stored, they are stored in plain text.

## The built app is refused in a frame only once its script runs

- **Area:** app
- **Found:** 2026-10-22
- **Workaround:** the built app mounts nothing in a frame and shows a link that opens it in a tab of its own
  (`src/frameGuard.ts`).
- **Fix:** EP-13

GitHub Pages sends no headers, and a meta-tag Content-Security-Policy cannot carry `frame-ancestors`, so another page
can frame the app; only the start-up check stops it from running there.

## A copied password stays on the clipboard

- **Area:** app, cli
- **Found:** 2026-10-22
- **Workaround:** copy something else over it, and clear clipboard history by hand.
- **Fix:** EP-7

Neither Copy button nor `tep --copy` clears the clipboard, so clipboard history, sync or a later paste can reach the
password.

## Difficulty is scored for a physical QWERTY keyboard only

- **Area:** core
- **Found:** 2026-10-15
- **Workaround:** —
- **Fix:** EP-12

The typing model assumes QWERTY on a physical keyboard. Other layouts and phone keyboards are not modelled, so
Difficulty is not claimed to be reliable for them.
