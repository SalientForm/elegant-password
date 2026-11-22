---
path: README.md
kind: documentation
lastModified: 2026-11-22
verdict: partially-stale
tracked: [EP-M1.1]
---

## Stale content

The Layout section's command-line list still names `src/cli/names.ts` and `src/cli/configVersion.ts`, which P1 of the core package's plan moved to `src/lib/config/` (`names.ts`, `version.ts`); verified with `ls src/cli src/lib/config`. Every other `.ts` path it names exists, and the commands and ports under Use match `package.json` and the Vite and Playwright configs.

## Future content

The package, config version 2 and "typing mode" are still to be documented here, in P8 of the core package's plan.

## Recommendation

Update the Layout section for `src/lib/config/` when P8 of the core package's plan rewrites the README.
