# Roadmap

Reviewed: 2026-11-23

What gets built next, and in what order. A **milestone** (`EP-M<n>`) is one outcome; a **phase** (`EP-M<n>.<k>`) is an
independently shippable step towards it. The order under **Sequence** is a forecast, not a commitment. Shipped phases
collapse to a row under **Completed**. Small or unplanned items live in the [TODO list](TODO.md);
work that aligns with no milestone gets an `EP-X<n>` id under **Outside the roadmap**. The format is Workspace Wayfinder's (its `docs/formats.md`).

## Sequence

1. EP-M1.1

## EP-M1. The core as a package

Dossier's password dialog, and any other caller, generates and scores passwords with Elegant Passwords' core from an
npm package, `@salientform/elegant-passwords`, configured by typing mode, site preset and only the values it
overrides, with `tep`'s config as the one configuration format for the web app, the CLI and the package.

### EP-M1.1 The core as a package, `@salientform/elegant-passwords`

- **Status:** in progress
- **Kind:** feature
- **Goal:** publish `src/lib` as a library with a documented, stable API: a caller passes the typing mode, the site preset and only the values it overrides, and every value it leaves out takes the package's default; the package resolves and checks the result and returns the problems, never fixing them quietly. Asked for by Dossier (2026-10-22), its most urgent item.
- **Not in scope:** one sentence mode's screen and algorithm (EP-2), `tep` on npm, a CLI with no dependencies (EP-11), a worker.
- **Depends on:** —
- **Spec:** docs/specs/2026-11-03-core-package-design.md
- **Plan:** docs/plans/2026-11-18-core-package-plan.md

P1 to P3 of the plan are built (the config model in `src/lib/config/`, reading a configuration in the core, config
version 2 with `app-mode` and `typing-mode`); P4 to P8 are still to come. Whether and when to publish is still open (the spec's §10), and the npm organisation
the package would publish under is EP-5 in the TODO list.

## Completed

| ID | Title | Shipped | Spec / plan |
| --- | --- | --- | --- |

## Outside the roadmap

Next X: 1

| ID | Title | Spec | Plan |
| --- | --- | --- | --- |
