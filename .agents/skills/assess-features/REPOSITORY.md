# assess-features in Elegant Passwords

The first run's proposal (2026-11-23), before its settings were in the config:

```text
features proposals — 2 test runners, 89 test files, 1 source roots

| Setting | Proposed | From |
| --- | --- | --- |
| `areas.features.tests` | `{"placeholder":{"reason":"The test files cannot be listed: the inventory parses them with the TypeScript 5 compiler API, and this repository resolves typescript 7.0.2, which has none.","toFill":"Move the repository to typescript 5.x (5.9 or later) and run assess-features again, which sets areas.features.tests and maps the tests to features. On TypeScript 7 it stays a placeholder: the kit loads the one package named typescript."}}` | the repository's typescript (typescript 7.0.2) |
| `areas.features.sourceRoots` | `["src"]` | each package's src directory |
| `productRoutes` | `"wayfinder/src/product-routes.json"` | the hooks file's productRoutes (src/App.tsx) |

judged: areas.features.tests.infrastructure — the tests of tooling, the platform and shared code, which no feature owns; never a feature's test
judged: areas.features.directory — one file per feature: one per route group of the mirror, and one per feature without a route
judged: areas.features.sourceRoots — narrow each root to the product's pages and libraries where the package holds more

with typescript 5 installed, areas.features.tests.include would be: e2e/**/*.{test,spec}.{ts,tsx,js,jsx,mts,mjs}, **/*.{test,spec}.{ts,tsx,js,jsx,mts,mjs}
no test config writes a json-summary coverage report: leave coverage unset, and the kit shows it as a placeholder

would write: wayfinder/src/product-routes.json — the route mirror: 3 routes, 3 sidebar paths (run with --write)
```

## What was judged

- **The routes.** The product has no router library: `src/App.tsx` holds its three pages in `PAGES`, each a hash link
  (`#/`, `#/scoring`, `#/fun`) and a header tab. The hooks file (`wayfinder/src/workspace.hooks.mjs`) reads that array;
  its `productRoutes` returns the hash paths as routes and as the navigation. A new page is a new `PAGES` entry, and
  the route mirror is rebuilt with `propose.mjs --write`.
- **The catalogue** (`docs/features`): one feature per page (`passwords`, `scoring`, `fun`), `tep` (live, reached
  from a terminal, no route) and `core-package` (planned, EP-M1.1). The core in `src/lib/` serves every feature:
  Scoring and Fun claim the core files their pages import, Passwords claims the whole core and the web app's state,
  and `tep` claims `src/cli/` and the config model in `src/lib/config/`.
- **`sourceRoots`** stays `src`: it holds only the product (the web app, the command line and their core).
- **Unclaimed on purpose:** `src/lib/testTitles.json`, written and read by `pnpm test:titles`, test tooling no
  feature owns.
- **Tests are a placeholder:** the repository is on TypeScript 7 alone. Installing TypeScript 5 beside it is not
  possible (the kit loads the one package named `typescript`), and moving the repository back to 5 is not this
  skill's call. `tests.infrastructure` is not set while the tests are a placeholder.
- **Coverage is unset:** `@vitest/coverage-v8` is installed but no config writes a `json-summary` report.
