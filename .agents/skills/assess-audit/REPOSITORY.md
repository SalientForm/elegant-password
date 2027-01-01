# Assess Audit: Elegant Passwords

## Rules

- The roadmap, TODO list, log and architecture document are `docs/ROADMAP.md`, `docs/TODO.md`, `docs/COMPLETED.md` and
  `docs/ARCHITECTURE.md`, with the id prefix `EP`. The TODO list was the root `TODO.md` in a free form until 2026-12-06. A
  review's future content is tracked by its `EP-` ids.
- Specs are working documents: once built, their decisions move to `docs/decisions.md`, a README (the root's or
  the one beside the code, under `src/`) or `docs/algorithm-flow.md`, and the spec and its plan are deleted
  (`docs/decisions.md`). So a completed phase's row in the log names `docs/decisions.md`, not its spec and plan. While a spec
  or plan exists in `docs/specs/` or `docs/plans/`, it carries its front matter (`state`, `summary`, and `spec` on a plan)
  and its `**Item:**` line like any other.
- Verification after a sweep: `pnpm -C workspace check` (which typechecks the workspace), `pnpm typecheck` and `pnpm test`.

## Last run

2026-12-31, the fresh install of 0.9.0-rc.1: the settings are those of 2026-12-29, and the reviews moved into `workspace/reviews/`.

| Setting | Value | From |
| --- | --- | --- |
| `areas.audit.specDirs` | `docs/specs`, `docs/plans` | no spec or plan is open: the defaults |
| `docs/ROADMAP.md` `Kinds:` | `feature, infrastructure, migration, bug` | the defaults |
| `docs/TODO.md` `Areas:` | `app, core, cli, docs, repo` | as before; no entry uses `docs` yet |
| `docs/TODO.md` `Sources:` | `idea, user, dossier, audit, issues, feature-audit:` | as before, with `issues` (the five known problems of the old `ISSUES.md`) and `feature-audit:` (the feature audit) |
| `areas.audit.ignore` | none | no fixture holds markdown |

- The move to 0.8.0 gave each of the 40 TODOs a kind, which the old list did not have, read from its text: `bug` for something that
  works wrongly today (EP-32 to EP-40), `infrastructure` for what no user sees (EP-4, EP-16, EP-22, EP-25, EP-31, EP-41),
  `feature` for the rest, the `tep` decisions to revisit (EP-5 to EP-17, but for EP-16) among them.
- "A copied password stays on the clipboard" was in two areas, `app, cli`. An entry has one: `app`, since `tep`'s half has
  EP-18.
