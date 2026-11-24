# assess-features in Elegant Passwords

The first run's proposal (2026-11-23), before `--write` and before its settings were in the config:

```text
features proposals — 2 test runners, 89 test files, 1 source roots

| Setting | Proposed | From |
| --- | --- | --- |
| `areas.features.tests` | `{"placeholder":{"reason":"The test files cannot be listed: the inventory parses them with the TypeScript 5 compiler API, and this repository resolves typescript 7.0.2, which has none.","toFill":"Move the repository to typescript 5.x (5.9 or later) and run assess-features again, which sets areas.features.tests and maps the tests to features. On TypeScript 7 it stays a placeholder: the kit loads the one package named typescript."}}` | the repository's typescript (typescript 7.0.2) |
| `areas.features.sourceRoots` | `["src"]` | each package's src directory |
| `areas.features.directory` | `"docs/features"` | the kit's default: one markdown file per feature |
| `productRoutes` | `"wayfinder/src/product-routes.json"` | the hooks file's productRoutes (src/App.tsx) |

judged: areas.features.tests.infrastructure — the tests of tooling, the platform and shared code, which no feature owns; never a feature's test
judged: the catalogue — one file per feature in the directory: one per route group of the mirror, and one per feature without a route
judged: areas.features.reviewedAt — today, once the catalogue is written
judged: areas.features.sourceRoots — narrow each root to the product's pages and libraries where the package holds more

with typescript 5 installed, areas.features.tests.include would be: e2e/**/*.{test,spec}.{ts,tsx,js,jsx,mts,mjs}, **/*.{test,spec}.{ts,tsx,js,jsx,mts,mjs}
no test config writes a json-summary coverage report: leave coverage unset, and the kit shows it as a placeholder

would write: wayfinder/src/product-routes.json — the route mirror: 3 routes, 3 sidebar paths (run with --write)
```

## What was judged, and why

- **Every proposed value was taken.** `sourceRoots` stays `src`: every file under it is the product's (the web app,
  the core and `tep`); `scripts/` and `build/` are tooling, outside it.
- **Tests are a placeholder**: the repository is on TypeScript 7 (`typescript` 7.0.2), whose package has no compiler
  API, and it cannot hold TypeScript 5 beside it. So `tests.infrastructure` is not set either; once tests can be
  listed, its candidates are `src/boundaries.test.ts`, `src/workflows.test.ts`, `scripts/linkCli.test.mjs`,
  `src/lib/testTitles.test.ts` and `src/lib/devStats.test.ts` (tests of the repository's own rules and tooling).
- **Coverage is the kit's placeholder**: `@vitest/coverage-v8` is installed but no test config writes a
  `json-summary`. Adding one is a change to the product's test config, left to the user.
- **The route mirror** comes from the hooks file's `productRoutes` (`wayfinder/src/workspace.hooks.mjs`): the product
  has no router library, and `src/App.tsx` lists its pages in `PAGES`, each a hash path (`#/scoring` is `/scoring`).
- **The catalogue**: one feature per page (Passwords, Scoring, Fun), `tep` (live, reached from a terminal, no route)
  and the core as a package (planned, EP-M1.1). Each feature's `sources` are the files its page imports, worked out
  from the imports: the core (`src/lib`) serves Passwords and `tep` alike, so each lists the core files it imports.
  Fun claims its page, the prompts and the dev statistics only: the prompts read the rest by name.
- **Unclaimed on purpose**: `src/cli/testing.ts` and `src/lib/testRandom.ts` are test helpers (a fake terminal,
  seeded randomness) that no feature's code imports.

## This repository's practice

- Re-derive a feature's `sources` from the imports when its page changes: the closure of `src/main.tsx` (without the
  lazy Scoring and Fun pages) for Passwords, of `src/cli/bin.ts` for `tep`.
- Verify with `pnpm typecheck` and `pnpm test` beside `pnpm workspace:check`.
