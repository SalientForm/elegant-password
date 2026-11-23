# assess-features in Elegant Passwords

The first run's proposal (2026-11-23), before its settings were in the config:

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

## What was judged

- **The routes.** The app has no router: `src/App.tsx` picks one of three pages from the location hash. The hooks
  file's `productRoutes` (`wayfinder/src/workspace.hooks.mjs`) reads its `PAGES` list and writes each hash link as a
  path (`#/scoring` → `/scoring`); the header's navigation links every page, so the sidebar paths are the same three.
- **Tests stay a placeholder** while the repository is on TypeScript 7 alone (`typescript` ^7 in `package.json`):
  moving the product to TypeScript 5 for the workspace is not this skill's call. `tests.infrastructure` is therefore
  unset. With TypeScript 5, `include` would be the two globs above, and `scripts/*.test.mjs`, `src/boundaries.test.ts`,
  `src/workflows.test.ts` and `src/lib/testTitles.test.ts` would be the infrastructure (the repository's own rules and
  tooling).
- **Coverage stays the kit's placeholder:** `vite.config.ts` configures no `json-summary` reporter, and the product's
  test config is not changed for the workspace.
- **`sourceRoots` stays `src`:** the package holds only the product (the web app, the core and `tep`).
- **The catalogue:** one feature per page (`passwords`, `scoring`, `fun`), `tep` as a live feature without a route
  (its users reach it from a terminal), and `core-package`, planned on the roadmap (EP-M1.1). The core (`src/lib/`)
  serves every front end, so Passwords and `tep` both claim it, and Scoring the modules its page reads.
- **`src/lib/testTitles.json`** (every test title, written by `pnpm test:titles`) belongs to Fun: both of its prompts
  list the tests from it. No source file is left unclaimed.
