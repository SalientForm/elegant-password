# Issues

Reviewed: 2026-11-22

Known problems and limits in what exists today. Each says how to work around it and what would fix it; an issue is
deleted once it is fixed. Ideas and planned work are not issues: they belong in [TODO.md](TODO.md) and
[ROADMAP.md](ROADMAP.md).

## My list is not kept on the shared GitHub Pages origin

- **Area:** app
- **Found:** 2026-10-20
- **Workaround:** run the app locally (`pnpm dev`), or deploy it to a domain of its own (`PAGES_DOMAIN`, README "Deploy")
- **Fix:** EP-13

The deployed app at `salientform.github.io/elegant-password/` shares its origin with every Pages site of the
organisation, so My list and the current batch stay in memory for the visit and are gone on reload; only the settings
are stored there (README, "Survives a refresh"; `src/state/origin.ts`). On its own origin the list is kept in
localStorage in plain text.

## Framing is refused only after a script runs

- **Area:** app
- **Found:** 2026-10-22
- **Workaround:** none needed: the built app, framed, mounts nothing and shows a notice with a link (`src/frameGuard.ts`)
- **Fix:** EP-13

GitHub Pages sends no headers the app can set, so the Content-Security-Policy is a meta tag, which cannot carry
`frame-ancestors`. Another page can frame the app until the start-up check runs (`docs/decisions.md`, "Build and
deploy").

## Copied passwords stay on the clipboard

- **Area:** cli
- **Found:** 2026-10-22
- **Workaround:** clear or overwrite the clipboard after pasting
- **Fix:** EP-7

Neither the web app's Copy buttons nor `tep --copy` clear the clipboard, so a copied password stays there, and in
clipboard history or sync, until something replaces it (audit L16, accepted for now).

## Difficulty is scored for a physical QWERTY keyboard only

- **Area:** core
- **Found:** 2026-10-20
- **Workaround:** —
- **Fix:** EP-12

The typing model assumes QWERTY on a physical keyboard. The typing test reads a phone's soft keyboard, but difficulty
is not scored for it, so phone results are not claimed to be reliable.
