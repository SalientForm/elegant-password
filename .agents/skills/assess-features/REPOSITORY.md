# assess-features in Elegant Passwords

The first run's proposal (2026-11-22, `node .agents/skills/assess-features/scripts/propose.mjs`):

| Setting | Proposed | From |
| --- | --- | --- |
| `areas.features.tests` | `{"placeholder":{"reason":"The test files cannot be listed: the inventory parses them with the TypeScript 5 compiler API, and this repository resolves typescript 7.0.2, which has none.","toFill":"The repository's typescript at 5.x (5.9 or later), then assess-features again, which sets areas.features.tests and maps the tests to features. On TypeScript 7 this stays a placeholder: the kit loads the one package named typescript."}}` | the repository's typescript (typescript 7.0.2) |
| `areas.features.sourceRoots` | `["src"]` | each package's src directory |
| `productRoutes` | `"wayfinder/src/product-routes.json"` | the hooks file's productRoutes (src/App.tsx) |

judged: areas.features.tests.infrastructure — the tests of tooling, the platform and shared code, which no feature owns; never a feature's test
judged: areas.features.directory — one file per feature: one per route group of the mirror, and one per feature without a route
judged: areas.features.sourceRoots — narrow each root to the product's pages and libraries where the package holds more

with typescript 5 installed, areas.features.tests.include would be: e2e/**/*.{test,spec}.{ts,tsx,js,jsx,mts,mjs}, **/*.{test,spec}.{ts,tsx,js,jsx,mts,mjs}
no test config writes a json-summary coverage report: leave coverage unset, and the kit shows it as a placeholder

up to date: wayfinder/src/product-routes.json — the route mirror: 3 routes, 3 sidebar paths

## What was judged, and why

- **`tests`:** the proposal's placeholder, as written. The repository is on TypeScript 7 alone (`typescript` 7.0.2,
  for `tsc -b`), and the kit loads the one package named `typescript`, so the inventory cannot run here. With
  TypeScript 5, `tests.include` would be the two globs above; `tests.infrastructure` would then be judged (the
  `scripts/` and `build/` tests, `src/boundaries.test.ts`, `src/workflows.test.ts`).
- **`coverage`:** unset. `vite.config.ts` has no coverage block writing `json-summary`, so the kit shows the coverage
  as its placeholder.
- **`sourceRoots`:** `src`, as proposed, not narrowed: everything under it is product code of one of the features
  (the web app's pages, the shared core, `tep`).
- **`directory`:** `docs/features`, beside the document set (`docs/FEATURES.md` lists it).
- **The route mirror** is built by `propose.mjs --write` from the hooks file's `productRoutes`
  (`wayfinder/src/workspace.hooks.mjs`), which reads the `PAGES` table of `src/App.tsx`: the product has no router
  library, only hash routes (`#/`, `#/scoring`, `#/fun`), and the same table is its navigation.

## What counts as a feature here

- A page of the web app: Passwords (`/`), Scoring (`/scoring`), Fun (`/fun`).
- `tep`, reached from a terminal: live, without a route.
- The shared core (`src/lib`), reached through both front ends: live, without a route. It is claimed whole
  (`src/lib/**`) rather than file by file, since both front ends reach the whole engine through the same calls
  (`src/boundaries.test.ts`).
- The core as a package, planned (EP-M1.1).

## This repository's rules

- Verify with `pnpm workspace:check`, `pnpm typecheck` and `pnpm test`; `pnpm test:e2e` after a change to a page.
