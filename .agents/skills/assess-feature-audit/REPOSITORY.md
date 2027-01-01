# Assess Feature Audit: Elegant Passwords

## Rules

- `src/lib/config/resolve.ts` is in `unusedExports.ignore`: the sweep reports its `changedOptions` as used nowhere, though
  `src/lib/index.ts` calls it. Take the entry out once the kit's sweep sees that use.
- An export the package offers its callers is in `src/lib/index.ts`; anything else exported under `src/` is internal, so
  one that nothing uses is dead code.

## Last run

2026-12-31, built afresh for 0.9.0-rc.1, with the same result as the first feature audit here, of 2026-12-29.

| Setting | Value | From |
| --- | --- | --- |
| `areas.audit.unusedExports.roots` | `src` | where the source files are |
| `areas.audit.unusedExports.entries` | the kit's defaults, then `src/cli/bin.ts`, `src/lib/zxcvbnEntry.ts`, `src/styles.css`, `src/test.setup.ts` | the files the build, the tests and the package load by name |
| `areas.audit.unusedExports.ignore` | `src/lib/config/resolve.ts` | judged: a false report (above) |
| `areas.audit.featureAudit` | `workspace/src/feature-audit.json` | beside the About manifest |

The sweep reported four exports. Three were confirmed by reading every mention of them, and are the audit's findings. Only
dead code was looked for: unreachable features, stale TODOs and recommendations were not read for in this run.
