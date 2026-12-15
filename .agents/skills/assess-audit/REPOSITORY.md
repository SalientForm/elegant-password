# Assess Audit: Elegant Passwords

- The roadmap, TODO list and architecture document are `docs/ROADMAP.md`, `docs/TODO.md` and `docs/ARCHITECTURE.md`,
  with the id prefix `EP`. The TODO list was the root `TODO.md` in a free form until 2026-12-06. A review's future
  content is tracked by its `EP-` ids.
- Specs are working documents: once built, their decisions move to `docs/decisions.md`, a README (the root's or
  the one beside the code, under `src/`) or `docs/algorithm-flow.md`, and the spec and its plan are deleted (`docs/decisions.md`). A shipped phase's Completed
  row has `—` for its spec and plan. While a spec or plan exists in `docs/specs/` or `docs/plans/`, it carries its
  front matter (`state`, `summary`, and `spec` on a plan) and its `**Milestone:**` line like any other.
- Verification after a sweep: `pnpm workspace:check` (which typechecks the workspace), `pnpm typecheck` and `pnpm test`.
