# Roadmap

Reviewed: 2026-11-22

What gets built next, and in what order. A **milestone** (`EP-M<n>`) is one outcome; a **phase** (`EP-M<n>.<k>`) is an
independently shippable step towards it. The order under **Sequence** is a forecast, not a commitment. Shipped phases
collapse to a row under **Completed**. Small or unplanned items live in the TODO list;
work that aligns with no milestone gets an `EP-X<n>` id under **Outside the roadmap**. The format is Workspace Wayfinder's (its `docs/formats.md`).

This repository deletes a spec and its plan once their decisions are recorded in the README, `docs/decisions.md` or
`docs/algorithm-flow.md` (`docs/decisions.md`, decided 2026-10-21), so the work built before this roadmap was written
(the 2026-10-20 and 2026-10-21 audits, `tep`) has no spec left to list under Completed: its decisions are in those
documents and its history in git.

## Sequence

1. EP-M1.1

## EP-M1. The core as a package

Dossier generates passwords in its own password dialog with Elegant Passwords' core, as the npm package
`@salientform/elegant-passwords`, configured by typing mode, site preset and overrides, and `tep`'s config format is
the one configuration format of the web app, the CLI and the package.

### EP-M1.1 The core package, `@salientform/elegant-passwords`

- **Status:** in progress
- **Kind:** feature
- **Goal:** Publish `src/lib` as a library with a documented, stable API: a caller passes the typing mode, the site preset and only the values it overrides, and every value it leaves out takes the package's default; the package resolves and checks the result and returns the problems, never fixing them quietly. The config format `tep` writes (version 2, with `app-mode` and `typing-mode`) becomes the one way Elegant Passwords manages its configuration, in the web app and the CLI alike.
- **Not in scope:** One sentence mode's screen and algorithm (EP-2), `tep` on npm, a CLI with no dependencies (EP-11), and a worker; whether and when to publish is still to be decided (EP-5).
- **Depends on:** —
- **Spec:** docs/specs/2026-11-03-core-package-design.md
- **Plan:** docs/plans/2026-11-18-core-package-plan.md

P1 and P2 of the plan are built and merged into `main` (pull requests 11 and 12, 2026-11-18): the config model and reading a configuration are in `src/lib/config/`.

## Completed

| ID | Title | Shipped | Spec / plan |
| --- | --- | --- | --- |

## Outside the roadmap

Next X: 1

| ID | Title | Spec | Plan |
| --- | --- | --- | --- |
