# Roadmap

Reviewed: 2026-11-22

What gets built next, and in what order. A **milestone** (`EP-M<n>`) is one outcome; a **phase** (`EP-M<n>.<k>`) is an
independently shippable step towards it. The order under **Sequence** is a forecast, not a commitment. Shipped phases
collapse to a row under **Completed**. Small or unplanned items live in the [TODO list](TODO.md); work that aligns
with no milestone gets an `EP-X<n>` id under **Outside the roadmap**. The format is Workspace Wayfinder's (its
`docs/formats.md`).

## Sequence

1. EP-M1.1

## EP-M1. The core as a package

Dossier v1 generates passwords in its own password dialog with this tool's core, loaded on demand in the browser: the
core ships as `@salientform/elegant-passwords`, configured by typing mode, site preset and overrides, with `tep`'s
config as the one configuration format of the web app, the CLI and the package. Asked for by Dossier on 2026-10-22;
Dossier's password generator is blocked until it ships.

### EP-M1.1 The core as an npm package

- **Status:** in progress
- **Kind:** feature
- **Goal:** Publish `src/lib` as a library with a documented, stable API, as `@salientform/elegant-passwords`: a caller passes the typing mode, the site preset and only the values it overrides, every value it leaves out takes the package's default, and the package resolves and checks the result (`problemsOf`, `warningsOf`) and returns the problems, never fixing them quietly. The config format `tep` writes (version 2, with `app-mode` and `typing-mode`) becomes the one configuration of the web app and the CLI alike.
- **Not in scope:** one sentence mode's screen and algorithm (EP-2; the spec settles only its format), `tep` on npm, a CLI with no dependencies (EP-11), a worker (EP-14), and publishing, which is still to be decided (EP-5).
- **Depends on:** —
- **Spec:** docs/specs/2026-11-03-core-package-design.md
- **Plan:** docs/plans/2026-11-18-core-package-plan.md

The plan's P1 (the config model moves to `src/lib/config/`) and P2 (reading a configuration in the core) are built and
merged; P3 to P8 remain.

## Completed

| ID | Title | Shipped | Spec / plan |
| --- | --- | --- | --- |

## Outside the roadmap

Next X: 1

| ID | Title | Spec | Plan |
| --- | --- | --- | --- |
