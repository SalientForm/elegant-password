# assess-feature-audit in Elegant Passwords

The first run's proposal (2026-11-23), before its settings were in the config:

```text
feature-audit proposals — 1 exports used nowhere and 0 orphan files under src

| Setting | Proposed | From |
| --- | --- | --- |
| `areas.audit.unusedExports.roots` | `["src"]` | the directories holding the packages |
| `areas.audit.unusedExports.entries` | `["**/main.{ts,tsx,js,jsx}","**/index.html","**/vite.config.{ts,mts,js,mjs}","**/vitest.setup.ts","**/test-setup.ts","**/playwright.config.ts","**/eslint.config.{js,mjs}","src/cli/bin.ts"]` | the kit's defaults, and the files the configs, index.html files and package scripts name |
| `areas.audit.unusedExports.ignore` | `[]` | the workspace app and the fixtures under the roots |
| `areas.audit.featureAudit` | `"wayfinder/src/feature-audit.json"` | beside the About manifest |
| `areas.audit.todoSources` | `["feature-audit:"]` | added to the list: a todo finding's TODO entry names it |

judged: findings — each draft finding's title, summary, action and group, after confirming it; unreachable, todo and recommendation findings come from reading the product
judged: findings.status — open, or known and planned with the ref where the repository already records it

not drafted: 90 exports used only in their own file and 92 used only by tests, which are not dead code (scripts/find-unused-exports.mjs lists them)

would write: wayfinder/src/feature-audit.json — the draft feature audit: 1 dead-code findings (run with --write)
```

## What was judged

- **Written as proposed:** `roots`, `entries` and `featureAudit`, and `feature-audit:` added to `todoSources`.
  `ignore` stays unset: the workspace app (`wayfinder/`) is outside `src`, and `src` holds no fixtures.
- **The one draft finding is real:** `isCommonPassword` (`src/lib/common.ts`) has no caller; a grep of the
  repository confirms it. Its action names P4 of EP-M1.1, whose package API may export it instead.
- **No other finding:** the three pages are each linked from the header (`PAGES` in `src/App.tsx`), there is no
  `public/` directory, no API and no `TODO` or `FIXME` comment in `src/`. Deferred work lives in `docs/TODO.md`, not
  here.
- **One group,** `dead-code`, the draft's: there is nothing yet to group otherwise.
