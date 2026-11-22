# assess-features in Elegant Passwords

The first run's proposal (`node .agents/skills/assess-features/scripts/propose.mjs`, 2026-11-22):

| Setting | Proposed | From |
| --- | --- | --- |
| `areas.features.tests.include` | `["e2e/**/*.{test,spec}.{ts,tsx,js,jsx,mts,mjs}","**/*.{test,spec}.{ts,tsx,js,jsx,mts,mjs}"]` | playwright.config.ts, vite.config.ts |
| `areas.features.sourceRoots` | `["src"]` | each package's src directory |
| `productRoutes` | `"wayfinder/src/product-routes.json"` | the hooks file's productRoutes (src/App.tsx) |

judged: areas.features.tests.infrastructure — the tests of tooling, the platform and shared code, which no feature owns; never a feature's test
judged: areas.features.directory — one file per feature: one per route group of the mirror, and one per feature without a route
judged: areas.features.sourceRoots — narrow each root to the product's pages and libraries where the package holds more

no test config writes a json-summary coverage report: leave coverage unset, and the kit shows it as a placeholder

would write: wayfinder/src/product-routes.json — the route mirror: 3 routes, 3 sidebar paths (run with --write)

## Judged

- **The routes are hash routes.** The product has no router library: `src/App.tsx` picks its page from the location
  hash and lists the pages once, in `PAGES` (`#/` Passwords, `#/scoring` Scoring, `#/fun` Fun), which the desktop nav
  and the phone menu both render. The hooks file's `productRoutes` (`wayfinder/src/workspace.hooks.mjs`) reads that
  list, a reader of the repository's own, and writes each `#/x` as the route `/x`; the sidebar is the same list.
- **`tests` is a placeholder.** The repository is on TypeScript 7 alone (`typescript` 7.0.2), whose package has no
  compiler API, so the test inventory cannot parse. The proposal's globs above are the ones to set once `typescript` 5
  is installed beside it for the workspace; then map the tests: the Vitest files sit beside the code they test, and the
  two Playwright specs in `e2e/` need `@feature:` tags on each test (the smoke suite's to `passwords`, `my-list`,
  `test-a-password`, `scoring` and `fun`; the phone suite's to `passwords`, and its last test to `scoring` and `fun`). `tests.infrastructure` would take `src/boundaries.test.ts`,
  `src/workflows.test.ts`, `scripts/*.test.mjs`, `src/cli/bundle.test.ts` and `src/lib/testTitles.test.ts`.
- **Coverage is the kit's placeholder**: no test config writes a `json-summary` report.
- **`sourceRoots` stays `src`**: everything under it is the product (the core, the web app, `tep`, the prompts).
- **The catalogue** (`docs/features`): one feature per route (Passwords, Scoring, Fun), two parts of the Passwords
  page a reader names on their own (My list, Test a password), `tep`, and the planned core package (EP-M1.1).
  The core (`src/lib`) is claimed by Passwords as a whole, since its page runs the whole engine through
  `src/lib/pipeline.ts`; the other features claim the core files their pages import by name.
- **`tep` is `live`** though it has no route: the kit's statuses describe routed pages, and `live` (in use, and
  reachable, from a terminal) is the closest; `src/cli/*.ts` with `scripts/linkCli.mjs` and `tsdown.config.ts`.
- **A glob with `{a,b}` is quoted** in the front matter (`'src/lib/{a,b}.ts'`): unquoted, YAML reads the brace as a
  flow mapping and the file fails to load.
