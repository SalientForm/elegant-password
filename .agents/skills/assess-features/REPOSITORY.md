# assess-features in Elegant Passwords

The first run's proposal (`node .agents/skills/assess-features/scripts/propose.mjs`, 2026-11-22), written into
`wayfinder/src/workspace.config.mts` as proposed:

| Setting | Proposed | From |
| --- | --- | --- |
| `areas.features.tests` | a placeholder: the test inventory needs the TypeScript 5 compiler API, and the repository resolves typescript 7.0.2 | the repository's typescript (typescript 7.0.2) |
| `areas.features.sourceRoots` | `["src"]` | each package's src directory |
| `productRoutes` | `"wayfinder/src/product-routes.json"` | the hooks file's productRoutes (src/App.tsx) |

With typescript 5 installed, `areas.features.tests.include` would be
`e2e/**/*.{test,spec}.{ts,tsx,js,jsx,mts,mjs}` and `**/*.{test,spec}.{ts,tsx,js,jsx,mts,mjs}`. No test config writes a
`json-summary` coverage report, so `coverage` is unset and the kit shows it as a placeholder.

## Judged

- **The routes.** The product has no router library: `src/App.tsx` switches pages on the URL hash, from its `PAGES`
  array (`#/`, `#/scoring`, `#/fun`), which is also the header's navigation. The hooks file
  (`wayfinder/src/workspace.hooks.mjs`) reads that array; the mirror holds the three paths as `/`, `/scoring` and
  `/fun`, and the navigation is the same list.
- **`directory`**: `docs/features`, beside the document set.
- **The catalogue.** One feature per page (Passwords, Scoring, Fun, titled as the header labels them), one for `tep`,
  the command line, which has no route, and one `planned` feature for the core as a package (EP-M1.1). The main page's
  capabilities (the sentence modes, the rules, My list, the typing test) are sections of the Passwords feature, not
  features of their own: they share its one route.
- **`sources`.** The shared core, `src/lib/**`, is claimed whole by both front ends, Passwords and `tep`, since each
  reaches all of it through the same calls (`src/lib/pipeline.ts`); Scoring names the core files its page imports.
- **`sourceRoots`** stays `src`: the package holds only the product.
- **`tests.infrastructure`**: not set while `tests` is a placeholder. When it is filled, `src/boundaries.test.ts`,
  `src/workflows.test.ts`, `src/lib/testTitles.test.ts`, `src/lib/devStats.test.ts`, `scripts/**` and `src/cli/bundle.test.ts`
  test tooling and the repository rather than a feature.
- **Typescript 5 is not installed**: the repository typechecks with TypeScript 7 (`tsc -b`), and the kit loads the
  package named `typescript`, so installing 5 would replace the repository's compiler.

## Verifying

`node .agents/skills/assess-features/scripts/check-feature-catalogue.mjs`, then `pnpm workspace:check`.
