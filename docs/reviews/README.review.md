---
path: README.md
kind: documentation
lastModified: 2026-11-23
verdict: partially-stale
tracked: [EP-M1.1]
---

## Stale content

The Layout's command-line list names `configVersion.ts` among `src/cli`'s files and `names.ts` with the CLI's, but the config model moved to `src/lib/config/` in P1 of the core package's plan (`version.ts`, `names.ts`, `model.ts`, `text.ts` there; verified with `ls src/cli src/lib/config`). The rest checked against the scripts in `package.json`, `vite.config.ts` and `playwright.config.ts` (ports 4270 to 4273) and the workspace's scripts (4274, 4275).

## Future content

The package's install and API, config version 2 and "typing mode" come with P8 of the core package's plan.

## Recommendation

Update the Layout's `src/cli` list to the config model's new place in `src/lib/config/`.
