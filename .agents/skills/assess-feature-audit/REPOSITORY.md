# assess-feature-audit in Elegant Passwords

The first run's proposal (2026-11-22, `node .agents/skills/assess-feature-audit/scripts/propose.mjs`, before `--write`):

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

would write: wayfinder/src/feature-audit.json — the draft feature audit: 1 dead-code findings (run with --write)

## What was judged, and why

- **Written as proposed:** `unusedExports` (roots and entries; `ignore` empty and left unset, since the workspace app
  is outside `src`), `featureAudit`, and `feature-audit:` added to `todoSources`.
- **The one draft finding** was confirmed: `isCommonPassword` (`src/lib/common.ts`) has no caller; the app and `tep`
  call `commonRank` instead. Its action names the choice EP-M1.1 brings, since `src/lib` becomes a package whose
  exports are its API.
- **No other finding:** every route in the mirror has a header link (`src/App.tsx`'s `PAGES`); the product has no
  roles, no API and no `public/` assets; no `TODO` or `FIXME` comment remains in `src/`.
- **Groups:** one, `dead-code`, the draft's.

## This repository's rules

- When EP-M1.1 settles the package's API (`src/lib/index.ts`), add `src/lib/index.ts` to `unusedExports.entries` or
  `src/lib/` to `ignore`, so the package's public exports are not reported as dead.
- Verify with `pnpm workspace:check`, `pnpm typecheck` and `pnpm test`.
