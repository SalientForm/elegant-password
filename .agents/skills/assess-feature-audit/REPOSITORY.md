# assess-feature-audit in Elegant Passwords

The first run's proposal (`node .agents/skills/assess-feature-audit/scripts/propose.mjs`, 2026-11-22):

| Setting | Proposed | From |
| --- | --- | --- |
| `areas.audit.unusedExports.roots` | `["src"]` | the directories holding the packages |
| `areas.audit.unusedExports.entries` | `["**/main.{ts,tsx,js,jsx}","**/index.html","**/vite.config.{ts,mts,js,mjs}","**/vitest.setup.ts","**/test-setup.ts","**/playwright.config.ts","**/eslint.config.{js,mjs}"]` | the kit's defaults |
| `areas.audit.unusedExports.ignore` | `[]` | the workspace app and the fixtures under the roots |
| `areas.audit.featureAudit` | `"wayfinder/src/feature-audit.json"` | beside the About manifest |
| `areas.audit.todoSources` | `["feature-audit:"]` | added to the list: a todo finding's TODO entry names it |

judged: findings — each draft finding's title, summary, action and group, after confirming it; unreachable, todo and recommendation findings come from reading the product
judged: findings.status — open, or known and planned with the ref where the repository already records it

would write: wayfinder/src/feature-audit.json — the draft feature audit: 62 dead-code findings (run with --write)

## Judged

- **`src/cli/bin.ts` is an entry**: `tsdown.config.ts` builds `tep` from it and nothing imports it, so the sweep
  reported it as an orphan file. It is added to `unusedExports.entries`; the proposal did not read tsdown's config.
- **No library is ignored**: `src/lib` will be the package's public API (EP-M1.1), but its index
  (`src/lib/index.ts`) does not exist yet; once it does, its exports are the package's API and belong in `ignore`.
- **The draft's 61 findings came down to 2.** The sweep reported 184 exports in 60 files. Read one by one:
  67 are exported types (interfaces and type aliases a module's signatures name), which are not findings; 109 are used
  in their own module and exported for its tests, so nothing is dead; 6 are used only by tests on purpose: the test
  support module `src/cli/testing.ts` (`fakeIo`, `flagsLayer`), the cache and observer counters the tests assert
  bounds with (`cachedModelCount`, `cachedSpellingCount`, `watchedCount`) and `QUESTION_FAIL_MS`, the wizard timing
  test's limit. What is left: `isCommonPassword`, called nowhere, and `loadRequirements`, called only by its test.
  So `propose.mjs` lists the other 59 files under `new:` on every run: they were confirmed not dead on 2026-11-22.
- **Nothing unreachable**: every route has a page link (`PAGES` in `src/App.tsx`), every member of the passwords
  context is read by a component, there is no `public/` directory, and no `TODO` or `FIXME` comment is in the code.
- **One group**, Dead code; no `todo` finding, so no TODO entry has a `feature-audit:` source yet.
