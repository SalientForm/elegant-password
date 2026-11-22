---
path: README.md
kind: documentation
lastModified: 2026-11-22
verdict: partially-stale
tracked: [EP-M1.1]
---

## Stale content

The Layout's `src/cli/` list names `names.ts` and `configVersion.ts`, which P1 of the core package's plan moved to `src/lib/config/` (`names.ts`, `version.ts`); the shared-core list does not mention `src/lib/config/` at all. Verified: `ls src/cli src/lib/config`, and every other file the Layout names exists. The feature list, the command line, Use and Deploy match `package.json`'s scripts and the workflows.

## Future content

The plan's P8 (Documentation) brings the README up to date with the package, its configuration and the changed typing mode.

## Recommendation

Update the Layout's command-line list to name the configuration modules where they now live, in `src/lib/config/`.
