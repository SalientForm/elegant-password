# assess-feature-audit in Elegant Passwords

The first run's proposal (2026-11-22, `node .agents/skills/assess-feature-audit/scripts/propose.mjs`), written into
`areas.audit` in `wayfinder/src/workspace.config.mts`:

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

not drafted: 91 exports used only in their own file and 92 used only by tests, which are not dead code (scripts/find-unused-exports.mjs lists them)

## What was judged

- **One group**, `dead-code`, the draft's: the audit holds one finding.
- **The finding** (`isCommonPassword`, `src/lib/common.ts`) was confirmed by grep: nothing but its declaration names it.
  Its action leaves the choice to the core package (EP-M1.1), whose API may want it.
- **Reachability:** the web app's three pages are each linked from the header and the phone menu (`PAGES` in
  `src/App.tsx`); no unreachable page, mode or asset was found. No `TODO` or `FIXME` comment is in `src`, so there is
  no `todo` finding.
- **No ignore:** `src/lib` will be the package's public API (EP-M1.1); once it ships, add its entry file to
  `unusedExports.entries` or `src/lib/` to `ignore`, so its exports are not reported as unused.

## Verifying

```bash
node .agents/skills/assess-feature-audit/scripts/find-unused-exports.mjs
node .agents/skills/assess-feature-audit/scripts/check-features-registry.mjs
```
