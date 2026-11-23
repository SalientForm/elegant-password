---
path: README.md
kind: documentation
lastModified: 2026-11-23
verdict: partially-stale
tracked: [EP-M1.1]
---

## Stale content

The Layout section's command-line list names `names.ts` and `configVersion.ts` among `src/cli/`'s modules, but step P1
of the core package's plan moved them to `src/lib/config/` (`names.ts`, `version.ts`), and `src/lib/config/` itself is
not listed; checked against the tree on 2026-11-23.

## Future content

The package, config version 2 and "typing mode" in the README are step P8 of the core package's plan.

## Recommendation

Fix the Layout section's config lines with step P8 of the core package's plan.
