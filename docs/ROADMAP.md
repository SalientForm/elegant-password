# Roadmap

Reviewed: 2026-11-22

What gets built next, and in what order. A **milestone** (`EP-M<n>`) is one outcome; a **phase** (`EP-M<n>.<k>`) is an
independently shippable step towards it. The order under **Sequence** is a forecast, not a commitment. Shipped phases
collapse to a row under **Completed**. Small or unplanned items live in the TODO list ([TODO.md](TODO.md));
work that aligns with no milestone gets an `EP-X<n>` id under **Outside the roadmap**. The format is Workspace Wayfinder's (its `docs/formats.md`).

## Sequence

1. EP-M1.1

## EP-M1. The core as a package

Dossier, and any other app, uses Elegant Passwords' core as the npm package `@salientform/elegant-passwords`,
configured by typing mode, site preset and overrides, with `tep`'s config as the one configuration format for the web
app, the CLI and the package. Asked for by Dossier on 2026-10-22, most urgent: Dossier v1's password generator is
blocked until it ships.

### EP-M1.1 The core package, `@salientform/elegant-passwords`

- **Status:** in progress
- **Kind:** feature
- **Goal:** Publish `src/lib` as a library with a documented, stable API, as `@salientform/elegant-passwords`, so a caller passes the typing mode, the site preset and only the values it overrides, and every value it leaves out takes the package's default; the package resolves and checks the result (`problemsOf`, `warningsOf`) and returns the problems, never fixing them quietly. The config format `tep` writes (version 2, with `app-mode` and `typing-mode`) becomes the one way Elegant Passwords manages its configuration, in the web app and the CLI alike.
- **Not in scope:** publishing to npm, still a separate decision (the spec's §10; EP-5 reserves the scope); one sentence mode's screen and algorithm (EP-2), whose config shape the spec settles only; shipping `tep` as the package's bin.
- **Depends on:** —
- **Spec:** docs/specs/2026-11-03-core-package-design.md
- **Plan:** docs/plans/2026-11-18-core-package-plan.md

The layering that turns a typing mode, a site preset and a few values into complete `GenerationSettings` lives in
`src/cli/resolve.ts` today, and moves into the package. File access and the line-numbered error messages stay in
`src/cli`, and the `output` section (count, format, copy, explain) stays CLI-only. The web app saves the last
configuration in localStorage in this format, in place of its own shape, and My list saves each password with the
whole configuration that made it (with no sentence, as a config never holds one), beside its hint. P1 and P2 of the
plan are built (branch `feature/core-package`, 2026-11-18).

## Completed

| ID | Title | Shipped | Spec / plan |
| --- | --- | --- | --- |

## Outside the roadmap

Next X: 1

| ID | Title | Spec | Plan |
| --- | --- | --- | --- |
