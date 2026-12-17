# Issues

Reviewed: 2026-12-06

Known problems and limits in what exists today. Each says how to work around it and what would fix it; an issue is
deleted once it is fixed. Ideas and planned work are not issues: they belong in [TODO.md](TODO.md) and
[ROADMAP.md](ROADMAP.md), each linked.

## A copied password stays on the clipboard

- **Area:** app, cli
- **Found:** 2026-10-22
- **Workaround:** copy something else, or clear the clipboard by hand, after pasting the password.
- **Fix:** EP-18

Neither the Copy buttons nor `tep --copy` clears the clipboard (accepted 2026-10-22, audit L16), so the password stays
there until something replaces it: clipboard history and sync can keep it, any program can read it, and it can be
pasted by mistake later. `docs/decisions.md`, "Input and persistence", has why the web app cannot clear it reliably.

## My list is not kept on the shared GitHub Pages address

- **Area:** app
- **Found:** 2026-10-20
- **Workaround:** run the app on its own origin (`pnpm dev`, or a deploy with `PAGES_DOMAIN` set), where the list is
  stored.
- **Fix:** the app's own domain (`PAGES_DOMAIN`, `docs/SETUP.md`, "Deploy"), then EP-24

`salientform.github.io` is an origin the organisation's other Pages sites share, so there the app keeps My list and
the current batch in memory for the visit only (`src/state/storage.ts`). On its own origin the list is kept in
localStorage in plain text.

## Framing is refused by a script, not a header

- **Area:** app
- **Found:** 2026-10-22
- **Workaround:** —
- **Fix:** EP-24

GitHub Pages sends no headers the app can set, so its Content-Security-Policy is a meta tag, which cannot refuse
framing. The built app, put in a frame, mounts nothing and shows a notice with a link instead (`src/frameGuard.ts`,
audit L7); a host that sends `frame-ancestors 'none'` would refuse it before any script runs.

## Difficulty is scored for a physical QWERTY keyboard only

- **Area:** core
- **Found:** 2026-10-20
- **Workaround:** read Difficulty as a desktop QWERTY figure; on another layout or a phone it does not apply.
- **Fix:** EP-23

The typing model assumes QWERTY on a physical keyboard. The typing test reads a soft keyboard's typing, but Difficulty
is not claimed to be reliable for phones, nor for Dvorak, Colemak, AZERTY or QWERTZ.

## Strength can read below a card's bits

- **Area:** core
- **Found:** 2026-10-22
- **Workaround:** —
- **Fix:** EP-20

Strength is worked out from the password alone and the bits from this tool exactly, so the two can disagree: with
Shortest on, a card's bits ignore the length window and can read well above the plan's exact figure, and made-up nouns
with a vowel still read as English letters (16.5 % of ten-finger cards with two made-up nouns read below their bits).
The figures are in `docs/decisions.md`, Scoring.
