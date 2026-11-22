---
path: README.md
kind: documentation
lastModified: 2026-11-22
verdict: partially-stale
---

## Stale content

The Layout's command-line list names `names.ts` and `configVersion.ts` under `src/cli/`, but P1 of the core package moved them to `src/lib/config/` (`names.ts`, `version.ts`), and the shared-core list does not name `src/lib/config/` at all. Verified: every file the Layout names was looked up with `git ls-files`; `configVersion.ts` exists nowhere and `names.ts` only in `src/lib/config/`. The scripts, ports and commands under "Use" match `package.json`, `vite.config.ts` and `playwright.config.ts`.

## Recommendation

Update the Layout's command-line list: drop `configVersion.ts` and `names.ts` from `src/cli/`, and list `src/lib/config/` among the shared core.
