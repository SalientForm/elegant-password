# Assess Feature Audit: Elegant Passwords

## Rules

- An export the package offers its callers is in `src/lib/index.ts`; anything else exported under `src/` is internal, so
  one that nothing uses is dead code.

## Last run

2026-12-31, built afresh for 0.9.0-rc.1, with the same result as the first feature audit here, of 2026-12-29
(the workspace had a placeholder before that).

| Setting | Value | From |
| --- | --- | --- |
| `areas.audit.unusedExports.roots` | `src` | where the source files are |
| `areas.audit.unusedExports.entries` | the kit's defaults, then `src/cli/bin.ts`, `src/lib/zxcvbnEntry.ts`, `src/styles.css`, `src/test.setup.ts` | the files the build, the tests and the package load by name |
| `areas.audit.featureAudit` | `workspace/src/feature-audit.json` | beside the About manifest |

The sweep reported four exports. Three were confirmed by reading every mention of them, and are the audit's findings; the
fourth, `changedOptions`, was a false report, which the sweep of 0.9.0-rc.2 no longer makes. Only dead code was looked for:
unreachable features, stale TODOs and recommendations were not read for in this run.
