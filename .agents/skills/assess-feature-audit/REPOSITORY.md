# assess-feature-audit in Elegant Passwords

The first run's proposal (2026-11-23), before `--write` and before its settings were in the config:

```text
feature-audit proposals — 1 exports used nowhere and 0 orphan files under src

| Setting | Proposed | From |
| --- | --- | --- |
| `areas.audit.unusedExports.roots` | `["src"]` | the directories holding the packages |
| `areas.audit.unusedExports.entries` | `["**/main.{ts,tsx,js,jsx}","**/index.html","**/vite.config.{ts,mts,js,mjs}","**/vitest.setup.ts","**/test-setup.ts","**/playwright.config.ts","**/eslint.config.{js,mjs}","src/cli/bin.ts"]` | the whole list, which replaces the kit's: its defaults, and the files the configs, index.html files and package scripts name |
| `areas.audit.unusedExports.ignore` | `[]` | the workspace app when it sits under a root, and the fixtures under the roots; none when neither does |
| `areas.audit.featureAudit` | `"wayfinder/src/feature-audit.json"` | beside the About manifest |
| `areas.audit.todoSources` | `["feature-audit:"]` | added to the list: a todo finding's TODO entry names it |

judged: findings — each draft finding's title, summary, action and group, after confirming it; unreachable, todo and recommendation findings come from reading the product
judged: findings.status — open, or known and planned with the ref where the repository already records it

not drafted: 90 exports used only in their own file and 92 used only by tests, which are not dead code (scripts/find-unused-exports.mjs lists them)

would write: wayfinder/src/feature-audit.json — the draft feature audit: 1 dead-code findings (run with --write)
```

## What was judged, and why

- **Every proposed value was taken** into `areas.audit`; `todoSources` gained `feature-audit:` beside `idea` and
  `user`. `ignore` stays empty: the workspace app (`wayfinder/`) is outside `src`, and `src` holds no fixtures.
- **One group, `dead-code`**: the sweep's one finding. No unreachable page (every page in `src/App.tsx`'s `PAGES` is
  linked from the header), no `TODO` or `FIXME` comment in `src`, and no recommendation was found.
- **The draft finding was confirmed** (`isCommonPassword`, referenced nowhere) and rewritten; its `reviewedAt` was set
  to the day of the run in local time (2026-11-23): `propose.mjs --write` wrote the UTC date, a day later.
- **`src/lib` is the planned package's API** (EP-M1.1): until that package names its exports, an export of the core
  used only in its own file is not a finding.
