# Skills

Reviewed: 2026-11-23

The agent skills this repository keeps: a skill is a written procedure an agent (or a person) follows for one kind
of task. This repository keeps no skills of its own; the Workspace Wayfinder skills it installs are listed below.
Skills from a vendor, a plugin or the user's machine are not listed here.

## Wayfinder skills collection

Installed from `@salientform/workspace-wayfinder` by `pnpm skills:install` into `.agents/skills/` (which Codex reads),
with a link to each from `.claude/skills/` (for Claude Code); the installer keeps them equal to the kit's. This
repository's own rules for one sit beside it in its `REPOSITORY.md`.

| Skill | What it does | Repository rules |
| --- | --- | --- |
| `assess-api` | Keeps the API area's consumer registry equal to the API and the product's calls. | [REPOSITORY.md](../.agents/skills/assess-api/REPOSITORY.md) |
| `assess-audit` | Reviews every markdown file and keeps the roadmap, the architecture document and the spec ledger current. | [REPOSITORY.md](../.agents/skills/assess-audit/REPOSITORY.md) |
| `assess-feature-audit` | Finds dead code, unused features and stale items, and records them in the feature audit. | [REPOSITORY.md](../.agents/skills/assess-feature-audit/REPOSITORY.md) |
| `assess-features` | Keeps the feature catalogue, the route mirror and the tests mapped to features. | [REPOSITORY.md](../.agents/skills/assess-features/REPOSITORY.md) |
| `assess-platform-docs` | Keeps the plain-language Platform Docs pages true to the product. | [REPOSITORY.md](../.agents/skills/assess-platform-docs/REPOSITORY.md) |
| `assess-workspace` | Builds the About manifest and keeps the About area true to the workspace. | [REPOSITORY.md](../.agents/skills/assess-workspace/REPOSITORY.md) |
| `document-repo` | Writes and refreshes this document set. | — |
| `todo` | Adds, plans, executes and drops entries in the TODO list. | — |
| `wayfinder-onboard` | Installs the workspace and turns an area into a placeholder or back. | [REPOSITORY.md](../.agents/skills/wayfinder-onboard/REPOSITORY.md) |
