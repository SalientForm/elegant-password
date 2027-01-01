# Assess Features: Elegant Passwords

## Rules

These take precedence over the skill's examples.

### Voice: a feature file is the user's side

The user's rule of 2026-12-06, which the skill itself follows since:

- **A feature file** (`docs/features/<id>.md`) holds the business motivation, written wholly from the user's
  experience. Its body has three sections: `## Why it exists`, `## What the user wants from it` and
  `## What using it is like`. No file paths, storage types, formats or exit codes.
- **The READMEs** hold the technical side: how it works, files, formats, exit codes, how to run and build. The detail
  is in the README beside the code (`src/lib/`, `src/components/`, `src/state/`, `src/cli/`, `e2e/`), and the root
  README stays short. A feature names its READMEs in `readmes`.
- **Platform Docs** (`docs/platform/`) and the CLI pages (`docs/cli/`) are the third voice: how to use each page or
  command, step by step.

A feature and a README section may map one to one; they read differently. The front matter (`sources`, `routes`,
`tests`) is unchanged by this rule: the Features area reads it.

### The catalogue

- Ten features, split as `docs/FEATURES.md` splits them. Three own a route (`passwords` `/`, `scoring` `/scoring`,
  `fun` `/fun`); the library and the tep CLI are features without a route, `live` because their users reach them
  another way.
- The routes are the hash links of `PAGES` in `src/pages.ts`, read by the hooks file (`#/scoring` is `/scoring`).
- `src/lib/testRandom.ts`, a seeded random helper only tests use, is claimed by `sentence-passwords`.
- Every Playwright test carries a `@feature:<id>` tag.

## Last run

2026-12-31, the fresh install of 0.9.0-rc.1: the settings of 2026-12-29, as judged then, and the route mirror written again.

| Setting | Value | Why |
| --- | --- | --- |
| `sourceRoots` | `src` | the app, its state, the core and the CLI are all product code |
| `tests.include` | `e2e/**/*.spec.ts`, `src/**/*.test.{ts,tsx}`, `scripts/**/*.test.mjs` | narrower than the proposal's `**`, which also matched the tests of the checkouts under `.worktrees/` |
| `tests.infrastructure` | `src/boundaries.test.ts`, `src/lib/csp.test.ts`, `src/workflows.test.ts` | the core's import layout, the build's Content-Security-Policy and the CI workflows: no feature owns them |
| `coverage` | unset | no test config writes a `json-summary` report |
| `productRoutes` | `workspace/src/product-routes.json` | the mirror, written by `propose.mjs --write` from the hooks file |

- On 2026-12-29 the ten feature files were kept as they were, but for two new keys: `readmes`, the READMEs beside each feature's code
  (every feature has one), and `platformDoc`, on the three features that have a page of their own.
- `docs/FEATURES.md` is now a table of the catalogue.
