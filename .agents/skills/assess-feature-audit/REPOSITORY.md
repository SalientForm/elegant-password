# assess-feature-audit in Elegant Passwords

The first run's proposal (`node .agents/skills/assess-feature-audit/scripts/propose.mjs`, 2026-11-22), written into
`wayfinder/src/workspace.config.mts` `areas.audit` as proposed:

| Setting | Proposed | From |
| --- | --- | --- |
| `areas.audit.unusedExports.roots` | `["src"]` | the directories holding the packages |
| `areas.audit.unusedExports.entries` | `["**/main.{ts,tsx,js,jsx}","**/index.html","**/vite.config.{ts,mts,js,mjs}","**/vitest.setup.ts","**/test-setup.ts","**/playwright.config.ts","**/eslint.config.{js,mjs}","src/cli/bin.ts"]` | the kit's defaults, and the files the configs, index.html files and package scripts name |
| `areas.audit.unusedExports.ignore` | `[]` | the workspace app and the fixtures under the roots |
| `areas.audit.featureAudit` | `"wayfinder/src/feature-audit.json"` | beside the About manifest |
| `areas.audit.todoSources` | `["feature-audit:"]` | added to the list: a todo finding's TODO entry names it |

The sweep drafted one finding; 91 exports used only in their own file and 92 used only by tests are not dead code.

## Judged

- **The draft finding** (`isCommonPassword`) is confirmed: grep finds no reference outside its declaration. Its action
  leaves room for the core package, whose API may keep it (EP-M1.1).
- **Groups**: the single `dead-code` group; nothing else was found, so no other group.
- **Reachability**: the three hash pages are all in the header's navigation (`src/App.tsx` `PAGES`); no page is
  unrouted and no navigation item lacks its page. No `TODO` or `FIXME` comment is in `src/`. No API, so no handler
  without a client.
- **`src/lib/`** is not ignored yet: it becomes a public API only with the core package's `src/lib/index.ts`
  (EP-M1.1, plan P4). Once that exists, add the index to `unusedExports.entries`, so the package's exports count as used.

## Verifying

`node .agents/skills/assess-feature-audit/scripts/check-features-registry.mjs`, then `pnpm workspace:check`.
