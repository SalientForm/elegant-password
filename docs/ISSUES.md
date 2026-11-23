# Issues

Reviewed: 2026-11-23

Known problems and limits in what exists today. Each says how to work around it and what would fix it; an issue is
deleted once it is fixed. Ideas and planned work are not issues: they belong in [TODO.md](TODO.md) and
[ROADMAP.md](ROADMAP.md), each linked.

## My list is not kept on GitHub Pages

- **Area:** app
- **Found:** 2026-10-20
- **Workaround:** run the app locally (`pnpm dev`), or give the deploy a domain of its own (`PAGES_DOMAIN`, the README's "Deploy")
- **Fix:** EP-13

https://salientform.github.io/elegant-password/ is an origin the organisation's other Pages sites share, so the app
keeps My list and the current batch in memory there (`src/state/origin.ts`): they are gone when the tab closes.

## A frame is refused by a script, not by a header

- **Area:** app
- **Found:** 2026-10-22
- **Workaround:** —
- **Fix:** EP-13

GitHub Pages sends no headers the app can set, so its Content-Security-Policy is a meta tag, which cannot carry
`frame-ancestors`. The built app checks at start-up whether it is framed and then mounts nothing
(`src/frameGuard.ts`); a header would refuse the frame before any script runs.

## A copied password stays on the clipboard

- **Area:** app, cli
- **Found:** 2026-10-22
- **Workaround:** copy something else after pasting the password
- **Fix:** EP-7

Neither the Copy buttons nor `tep --copy` clear the clipboard, so clipboard history and sync can keep the password.

## Difficulty is not reliable on a phone

- **Area:** core
- **Found:** 2026-10-20
- **Workaround:** —
- **Fix:** EP-12

Difficulty is scored for a physical QWERTY keyboard. The typing test reads a soft keyboard's typing, but a phone's
cost is switching layers, not reach, so its results are not claimed to be reliable.

## Strength can read below a card's bits

- **Area:** core
- **Found:** 2026-10-22
- **Workaround:** —
- **Fix:** EP-9

With "shortest" on, a card's bits ignore the length window and can read above the plan's exact figure, and made-up
nouns with a vowel read as English letters: Strength then shows below the card's bits (the figures are in
[decisions.md](decisions.md), Scoring).

## The workspace lists no tests by feature

- **Area:** repo
- **Found:** 2026-11-23
- **Workaround:** `pnpm test` and `pnpm test:e2e` list them by file
- **Fix:** —

Workspace Wayfinder's Features area parses test files with TypeScript 5's compiler API. This repository is on
TypeScript 7 alone, whose package has none, and the kit loads the one package named `typescript`, so the area's
tests are a placeholder.
