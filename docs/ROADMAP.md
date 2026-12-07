# Roadmap

Reviewed: 2026-12-06

What gets built next, and in what order. A **milestone** (`EP-M<n>`) is one outcome; a **phase** (`EP-M<n>.<k>`) is an
independently shippable step towards it. The order under **Sequence** is a forecast, not a commitment. Shipped phases
collapse to a row under **Completed**; this repository deletes a spec and its plan once built, and their decisions
live on in the READMEs, `docs/algorithm-flow.md` and `docs/decisions.md`. Small or unplanned items live in the TODO list;
work that aligns with no milestone gets an `EP-X<n>` id under **Outside the roadmap**. The format is Workspace
Wayfinder's (its `docs/formats.md`).

## Sequence

1. EP-M1.1

## EP-M1. The core as a package

The core is a library other products can use: Dossier v1 builds its password dialog on it, and its password generator
is blocked until it ships. Asked for by Dossier and the user on 2026-10-22, most urgent of Dossier's requests.

### EP-M1.1 The core as an npm package

- **Status:** in progress
- **Kind:** feature
- **Goal:** The core as an npm package, `@salientform/elegant-passwords`, configured by typing mode, site preset and
  overrides, with `tep`'s config (version 2, `app-mode` and `typing-mode`) as the one configuration format for the web
  app, the CLI and the package.
- **Not in scope:** publishing to npm (still open, spec §10); `tep` on npm; a CLI with no dependencies.
- **Depends on:** —
- **Spec:** docs/specs/2026-11-03-core-package-design.md
- **Plan:** docs/plans/2026-11-18-core-package-plan.md

P1 to P4 of the plan are built (the config model in `src/lib/config`, read in the core, config version 2 and the
package's API), and the one sentence box and its one engine with them; P5 (building and packing) is next.

## Completed

| ID | Title | Shipped | Spec / plan |
| --- | --- | --- | --- |

## Outside the roadmap

Next X: 1

| ID | Title | Spec | Plan |
| --- | --- | --- | --- |
