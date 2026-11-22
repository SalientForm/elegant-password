# Roadmap

Reviewed: 2026-11-22

What gets built next, and in what order. A **milestone** (`EP-M<n>`) is one outcome; a **phase** (`EP-M<n>.<k>`) is an
independently shippable step towards it. The order under **Sequence** is a forecast, not a commitment. Shipped phases
collapse to a row under **Completed**. Small or unplanned items live in the [TODO list](TODO.md);
work that aligns with no milestone gets an `EP-X<n>` id under **Outside the roadmap**. The format is Workspace Wayfinder's (its `docs/formats.md`).

Earlier work was planned in specs and plans that were deleted once built (their decisions are in
[decisions.md](decisions.md)), so nothing before this roadmap has a row under Completed.

## Sequence

1. EP-M1.1

## EP-M1. The core as a package

Dossier v1 generates passwords in its own password dialog with this tool's core, loaded on demand in the browser: a
caller states a typing mode, a site preset and only the values it overrides, everything left out takes the package's
default, and the problems come back to the caller, never fixed quietly. Dossier's password generator is blocked until
this ships; its other two asks (EP-1 and EP-2 in the TODO list) follow as they ship.

### EP-M1.1 The core as a package: `@salientform/elegant-passwords`

- **Status:** in progress
- **Kind:** feature
- **Goal:** Publish `src/lib` as a library with a documented, stable API, configured by typing mode, site preset and overrides, with `tep`'s config (version 2, `app-mode` and `typing-mode`) as the one configuration format for the web app, the CLI and the package.
- **Not in scope:** One sentence mode's screen and algorithm (EP-2), Keyboard patterns (EP-3), zxcvbn-ts merged into the core (EP-4), and whether and when to publish to npm.
- **Depends on:** —
- **Spec:** docs/specs/2026-11-03-core-package-design.md
- **Plan:** docs/plans/2026-11-18-core-package-plan.md

P1 (the config model in `src/lib/config/`) and P2 (reading a configuration in the core) of the plan are built and
merged; P3 to P8 are still to come.

## Completed

| ID | Title | Shipped | Spec / plan |
| --- | --- | --- | --- |

## Outside the roadmap

Next X: 1

| ID | Title | Spec | Plan |
| --- | --- | --- | --- |
