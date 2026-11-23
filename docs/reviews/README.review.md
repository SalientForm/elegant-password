---
path: README.md
kind: documentation
lastModified: 2026-11-23
verdict: partially-stale
tracked: [EP-M1.1]
---

## Stale content

The Layout's command-line list names `names.ts` and `configVersion.ts` under `src/cli/`, but they moved to `src/lib/config/` (`names.ts`, `version.ts`) in P1 of the core-package plan (verified: `ls src/cli src/lib/config`). The rest checked against the code: the scripts and ports under Use, the Deploy workflow and URL, and `tep`'s flags (`--typing-mode`).

## Future content

P8 of the core-package plan documents the package, config version 2 and "typing mode" here.

## Recommendation

Move the two files in the Layout to `src/lib/config/` now, and let P8 of EP-M1.1 add the package.
