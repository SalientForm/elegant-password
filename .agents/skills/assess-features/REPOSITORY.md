# assess-features in Elegant Passwords

The first run's proposal (2026-11-22, `node .agents/skills/assess-features/scripts/propose.mjs`), written into
`areas.features` and `productRoutes` in `wayfinder/src/workspace.config.mts`:

features proposals — 2 test runners, 89 test files, 1 source roots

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

would write: wayfinder/src/product-routes.json — the route mirror: 3 routes, 3 sidebar paths (run with --write)

## What was judged

- **Routes.** The web app has no router library: `src/App.tsx` switches its three pages on the location hash
  (`#/`, `#/scoring`, `#/fun`) from its `PAGES` list, which is also the header's navigation. The hooks file
  (`wayfinder/src/workspace.hooks.mjs`) reads that list for `productRoutes` (routes and sidebar alike, as absolute
  paths) and `navLabels`.
- **Features.** One per page (`passwords`, `scoring`, `fun`), one for `tep`, the command line, which has no route
  (`live`: its users reach it from a terminal), and one `planned` for the core package (EP-M1.1). The Passwords page's
  parts (site rules, suggestions, the tester, My list) share its one route, so they are one feature.
- **Sources.** `src/lib/**`, the shared core, is claimed by both front ends (`passwords`, `tep`); `scoring` and `fun`
  claim the core files their pages import. `sourceRoots` stays `src`: everything under it is product code.
- **Tests** stay the proposal's placeholder: the repository is on TypeScript 7 alone, and the kit loads the one package
  named `typescript`, so `typescript` 5 cannot be added beside it. No `tests.infrastructure` is set while the tests are
  a placeholder. Once they can be listed, `src/boundaries.test.ts`, `src/workflows.test.ts`,
  `src/lib/testTitles.test.ts`, `src/lib/devStats.test.ts` and `scripts/linkCli.test.mjs` test the repository's
  tooling and structure rather than a feature, and the E2E specs (`e2e/`) need `@feature:` tags.
- **Coverage** is left unset: no Vitest config writes a `json-summary` report, so the kit shows it as a placeholder.

## Verifying

```bash
node .agents/skills/assess-features/scripts/check-feature-catalogue.mjs
pnpm workspace:dev   # http://127.0.0.1:4274/features and /features/gaps
```
