# assess-feature-audit in Elegant Passwords

The first run's proposal (2026-11-23), before its settings were in the config:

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

## What was judged

- **Settings as proposed.** `ignore` stays unset: the workspace app (`wayfinder/`) is outside `src`, and `src` holds no
  fixtures. `src/cli/bin.ts` is the `tep` bundle's entry (`tsdown.config.ts`).
- **One group, Dead code**, for now: the sweep's one finding, `isCommonPassword` in `src/lib/common.ts`, confirmed
  with `git grep` (only its declaration).
- **Nothing unreachable:** the three pages are all linked from the header and the phone menu; the app modes hold only
  Sentences until Keyboard patterns is built (EP-3), which is planned, not dead. No `TODO` or `FIXME` comment is in the
  source. The large-module split is already a TODO entry (EP-20), so no recommendation repeats it.
- **When the core package's index lands (EP-M1.1)**, the exports it names are its public API: add `src/lib/index.ts`
  to `unusedExports.entries` then, or the sweep will report what only outside callers use.
