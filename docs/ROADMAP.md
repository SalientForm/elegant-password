# Roadmap

Reviewed: 2026-12-10

What gets built next, and in what order. A **milestone** (`EP-M<n>`) is one outcome; a **phase** (`EP-M<n>.<k>`) is an
independently shippable step towards it. The order under **Sequence** is a forecast, not a commitment. Shipped phases
collapse to a row under **Completed**; this repository deletes a spec and its plan once built, and their decisions
live on in the READMEs, `docs/algorithm-flow.md` and `docs/decisions.md`. Small or unplanned items live in the TODO list;
work that aligns with no milestone gets an `EP-X<n>` id under **Outside the roadmap**. The format is Workspace
Wayfinder's (its `docs/formats.md`).

## Sequence

1. EP-M1.2

## EP-M1. The core as a package

The core is a library other products can use: Dossier v1 builds its password dialog on it. Asked for by Dossier and
the user on 2026-10-22; the package itself shipped as EP-M1.1, and Dossier picks up the rest of what it asked for as
it ships.

### EP-M1.2 Auto draws a random separator

- **Status:** in progress
- **Kind:** feature
- **Goal:** Auto draws one separator at random for each password from the allowed symbols that are comfortable to
  type, and the bits count the draw exactly (log2 of the choices, once per password).
- **Not in scope:** a separator for each gap; a space among Auto's choices; how Strength reads a separator.
- **Depends on:** EP-M1.1
- **Spec:** docs/specs/2026-12-10-random-auto-separator-design.md
- **Plan:** docs/plans/2026-12-10-random-auto-separator-plan.md

## Completed

| ID | Title | Shipped | Spec / plan |
| --- | --- | --- | --- |
| EP-M1.1 | The core as an npm package, `@salientform/elegant-passwords`, with `tep`'s config (version 2) as the one configuration format for the web app, the CLI and the package | 2026-12-08 | docs/decisions.md |

## Outside the roadmap

Next X: 1

| ID | Title | Spec | Plan |
| --- | --- | --- | --- |
