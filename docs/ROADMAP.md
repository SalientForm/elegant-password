# Roadmap

Reviewed: 2026-11-23

What gets built next, and in what order. A **milestone** (`EP-M<n>`) is one outcome; a **phase** (`EP-M<n>.<k>`) is an
independently shippable step towards it. The order under **Sequence** is a forecast, not a commitment. Shipped phases
collapse to a row under **Completed**. Small or unplanned items live in the [TODO list](TODO.md);
work that aligns with no milestone gets an `EP-X<n>` id under **Outside the roadmap**. The format is Workspace Wayfinder's (its `docs/formats.md`).

## Sequence

1. EP-M1.1

## EP-M1. Dossier's password generator runs on the core

Dossier v1 uses the core as a package for its password dialog, and its password generator is blocked until the
package ships (asked for by Dossier on 2026-10-22, most urgent). Dossier also picks up Auto's random separator
(EP-1) and one sentence mode (EP-2) as they ship; both are in the TODO list until they are planned.

### EP-M1.1 The core as a package, `@salientform/elegant-passwords`

- **Status:** in progress
- **Kind:** feature
- **Goal:** Publish `src/lib` as a library with a documented, stable API, configured by typing mode, site preset and
  overrides, so a caller passes only the values it overrides and every value it leaves out takes the package's default;
  the package resolves and checks the result and returns the problems, never fixing them quietly. The config format
  `tep` writes (version 2, with `app-mode` and `typing-mode`) becomes the one way Elegant Passwords manages its
  configuration, in the web app, the CLI and the package.
- **Not in scope:** one sentence mode's screen and algorithm (EP-2), `tep` on npm, a worker; publishing to npm is still
  to be decided (EP-5).
- **Depends on:** —
- **Spec:** docs/specs/2026-11-03-core-package-design.md
- **Plan:** docs/plans/2026-11-18-core-package-plan.md

Steps P1 to P3 of the plan are built (branch `feature/core-package`, merged into `main` on 2026-11-23); P4 to P8 are open.

## Completed

| ID | Title | Shipped | Spec / plan |
| --- | --- | --- | --- |

## Outside the roadmap

Next X: 1

| ID | Title | Spec | Plan |
| --- | --- | --- | --- |
