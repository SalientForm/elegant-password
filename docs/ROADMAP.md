# Roadmap

Reviewed: 2026-12-17

What gets built next, and in what order. A **milestone** (`EP-M<n>`) is one outcome; a **phase** (`EP-M<n>.<k>`) is an
independently shippable step towards it. The order under **Sequence** is a forecast, not a commitment. Shipped phases
collapse to a row under **Completed**; this repository deletes a spec and its plan once built, and their decisions
live on in the READMEs, `docs/algorithm-flow.md` and `docs/decisions.md`. Small or unplanned items live in the TODO list;
work that aligns with no milestone gets an `EP-X<n>` id under **Outside the roadmap**. The format is Workspace
Wayfinder's (its `docs/formats.md`).

## Sequence

1. EP-M2.1

## EP-M2. Ready for other languages

The app's words, swaps, keyboard, grammar, presets, scoring tables, limits and text are data a second language can
replace, not code. Asked for by the user on 2026-12-17 as the first step towards other languages (`docs/TODO.md`,
EP-29), which stays a TODO until a language is chosen.

### EP-M2.1 A configuration library, loaded at startup

- **Status:** planned
- **Kind:** infrastructure
- **Goal:** All configuration data (word lists, swaps, the keyboard layout, grammar, presets, scoring tables, limits,
  the rules-text vocabulary and every block of user-facing text) moves out of the code into `src/catalog/`. It is JSON
  checked by a schema, loaded by each front end at startup and read by the core through one accessor, and every
  kind of swap is managed by one generic model. Every output stays byte for byte the same.
- **Not in scope:** a second language, a language picker or flag, a keyboard-layout choice, loading over the network.
- **Depends on:** —
- **Spec:** docs/specs/2026-12-17-configuration-library-design.md
- **Plan:** docs/plans/2026-12-17-configuration-library-plan.md

## Completed

| ID | Title | Shipped | Spec / plan |
| --- | --- | --- | --- |
| EP-M1.1 | The core as an npm package, `@salientform/elegant-passwords`, with `tep`'s config (version 2) as the one configuration format for the web app, the CLI and the package | 2026-12-08 | docs/decisions.md |
| EP-M1.2 | Auto draws its separator at random for each password, from the comfortable allowed symbols (never `@ ! \|`), and the bits count the draw | 2026-12-10 | docs/decisions.md |

## Outside the roadmap

Next X: 1

| ID | Title | Spec | Plan |
| --- | --- | --- | --- |
