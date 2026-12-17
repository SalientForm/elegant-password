# Roadmap

Reviewed: 2026-12-17

What gets built next, and in what order. A **milestone** (`EP-M<n>`) is one outcome; a **phase** (`EP-M<n>.<k>`) is an
independently shippable step towards it. The order under **Sequence** is a forecast, not a commitment. Shipped phases
collapse to a row under **Completed**; this repository deletes a spec and its plan once built, and their decisions
live on in the READMEs, `docs/algorithm-flow.md` and `docs/decisions.md`. Small or unplanned items live in the TODO list;
work that aligns with no milestone gets an `EP-X<n>` id under **Outside the roadmap**. The format is Workspace
Wayfinder's (its `docs/formats.md`).

## Sequence

> **Not generated yet.** No planned work is open: EP-M2.1 shipped on 2026-12-17, and publishing the package to npm is still to be discussed (`docs/TODO.md`, EP-4).
> **To fill:** write a spec for the next piece of work; its phase replaces this placeholder.

## Completed

| ID | Title | Shipped | Spec / plan |
| --- | --- | --- | --- |
| EP-M1.1 | The core as an npm package, `@salientform/elegant-passwords`, with `tep`'s config (version 2) as the one configuration format for the web app, the CLI and the package | 2026-12-08 | docs/decisions.md |
| EP-M1.2 | Auto draws its separator at random for each password, from the comfortable allowed symbols (never `@ ! \|`), and the bits count the draw | 2026-12-10 | docs/decisions.md |
| EP-M2.1 | A configuration library, loaded at startup: the word lists, swaps, keyboard layout, grammar, presets, scoring tables, limits, rules-text vocabulary and every sentence the app and `tep` say move into `src/catalog/`, JSON checked by a schema; every kind of swap is one generic model | 2026-12-17 | docs/decisions.md |

## Outside the roadmap

Next X: 1

| ID | Title | Spec | Plan |
| --- | --- | --- | --- |
