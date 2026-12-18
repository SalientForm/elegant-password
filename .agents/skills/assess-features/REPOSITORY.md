# Assess Features: Elegant Passwords

This repository's rules for the skill, from its first run on 2026-12-06. They take precedence over the skill's examples.

## Voice: a feature file is the user's side

The user's rule of 2026-12-06, which replaces the skill's "What it does" and "Edges" read from the code (the kit's
TODO WW-21 will change the skill to match):

- **A feature file** (`docs/features/<id>.md`) holds the business motivation, written wholly from the user's
  experience. Its body has three sections: `## Why it exists`, `## What the user wants from it` and
  `## What using it is like`. No file paths, storage types, formats or exit codes.
- **The READMEs** hold the technical side: how it works, files, formats, exit codes, how to run and build. The detail
  is in the README beside the code (`src/lib/`, `src/components/`, `src/state/`, `src/cli/`, `e2e/`), and the root
  README stays short.
- **Platform Docs** (`docs/platform/`) and the CLI pages (`docs/cli/`) are the third voice: how to use each page or
  command, step by step.

A feature and a README section may map one to one; they read differently. The front matter (`sources`, `routes`,
`tests`) is unchanged by this rule: the Features area reads it.

## Settings

| Setting | Value | Why |
| --- | --- | --- |
| `sourceRoots` | `src` | the app, its state, the core and the CLI are all product code |
| `tests.include` | `e2e/**/*.spec.ts`, `src/**/*.test.{ts,tsx}`, `scripts/**/*.test.mjs` | narrower than the proposal's `**`, which also matched the tests of the checkouts under `.worktrees/` |
| `tests.infrastructure` | `src/boundaries.test.ts`, `src/lib/csp.test.ts`, `src/workflows.test.ts` | the core's import layout, the build's Content-Security-Policy and the CI workflows: no feature owns them |
| `coverage` | unset | no test config writes a `json-summary` report |

## The catalogue

- Ten features, split as `docs/FEATURES.md` splits them. Three own a route (`passwords` `/`, `scoring` `/scoring`,
  `fun` `/fun`); the library and the tep CLI are features without a route, `live` because their users reach them
  another way.
- The routes are the hash links of `PAGES` in `src/pages.ts`, read by the hooks file (`#/scoring` is `/scoring`).
- `src/lib/testRandom.ts` stays unclaimed: a seeded random helper only tests use.
- Every Playwright test carries a `@feature:<id>` tag.
