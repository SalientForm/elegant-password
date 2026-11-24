# Roadmap

Reviewed: 2026-11-23

What gets built next, and in what order. A **milestone** (`EP-M<n>`) is one outcome; a **phase** (`EP-M<n>.<k>`) is an
independently shippable step towards it. The order under **Sequence** is a forecast, not a commitment. Shipped phases
collapse to a row under **Completed**. Small or unplanned items live in the [TODO list](TODO.md);
work that aligns with no milestone gets an `EP-X<n>` id under **Outside the roadmap**. The format is Workspace Wayfinder's (its `docs/formats.md`).

## Sequence

1. EP-M1.1
2. EP-M1.2
3. EP-M1.3

## EP-M1. Dossier's asks: the core as a package

Dossier v1 uses the core as a package for its password dialog. Its password generator is blocked until the first phase
ships; the other two it picks up as they ship (no made-up nouns in any mode was built on 2026-10-22,
`docs/decisions.md`). Asked for by the user on 2026-10-22, the first phase most urgent.

### EP-M1.1 The core as an npm package, configured by mode, preset and overrides

- **Status:** in progress
- **Kind:** feature
- **Goal:** Publish `src/lib` as a library with a documented, stable API, as `@salientform/elegant-passwords`, so a caller passes the typing mode, the site preset and only the values it overrides, and every value it leaves out takes the package's default; the package resolves and checks the result and returns the problems, never fixing them quietly. The config format `tep` writes becomes the one way Elegant Passwords manages its configuration, in the web app and the CLI alike, provided by the package.
- **Not in scope:** publishing to npm, which stays a separate decision (EP-3 registers the organisation); `tep` as the package's bin (EP-15).
- **Depends on:** —
- **Spec:** docs/specs/2026-11-03-core-package-design.md
- **Plan:** docs/plans/2026-11-18-core-package-plan.md

P1 to P3 of the plan are built (the config model in `src/lib/config`, reading it in the core, config version 2 with
`app-mode` and `typing-mode`).

### EP-M1.2 Auto picks a random symbol separator

- **Status:** not started
- **Kind:** feature
- **Goal:** Make Auto choose at random among the symbols the rules allow and the comfort rules permit (pinky stretch, Shift reach), falling back to a space and then none when no symbol is allowed. One separator for the whole password, drawn once (2026-11-03, the user's decision), from `crypto.getRandomValues`, counted toward the bits exactly (log2 of the choices, once per password). Space, None and a fixed symbol stay as they are.
- **Depends on:** —
- **Spec:** —
- **Plan:** —

Today Auto is a fixed order: `;` when the site allows it, else a space, else the first allowed and comfortable of
`. - , _`, else none.

### EP-M1.3 One sentence mode: one UI and one algorithm

- **Status:** not started
- **Kind:** feature
- **Goal:** Merge "Make up a sentence" and "Use my sentence" into one sentence box. Generate fills it with a made-up sentence the user can edit, and passwords are always made from the sentence in the box. An edited sentence is the user's, so it shows the scores (Strength, zxcvbn) rather than exact bits (2026-11-03, the user's decision, as Dossier chose). `tep`'s `--sentence` and the config's `sentence` options follow.
- **Depends on:** EP-M1.1 (the config's shape for the sentence is settled in the package's spec, so the format does not change again once the package ships)
- **Spec:** —
- **Plan:** —

Today these are two paths: planning and sampling slots with exact bits (`generate.ts`), and fitting a given sentence
(`fromSentence.ts`), with an edited made-up sentence already built as the user's own (`editedSentence`). EP-30 (split
the large modules) splits `generate.ts` and `fromSentence.ts` as part of it.

## Completed

| ID | Title | Shipped | Spec / plan |
| --- | --- | --- | --- |

## Outside the roadmap

Next X: 1

| ID | Title | Spec | Plan |
| --- | --- | --- | --- |
