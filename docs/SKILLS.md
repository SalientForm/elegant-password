# Skills

Reviewed: 2026-11-22

The agent skills this repository keeps: a skill is a written procedure an agent (or a person) follows for one kind
of task. It keeps no skill of its own yet: every skill here is one of the Workspace Wayfinder skills it installs. Skills from a vendor,
a plugin or the user's machine are not listed here. Claude Code reads them through `.claude/skills/`, Codex from
`.agents/skills/`.

## Wayfinder skills collection

Installed from `@salientform/workspace-wayfinder` by `pnpm skills:install`, which keeps them equal to the kit's;
this repository's own rules for one sit beside it in its `REPOSITORY.md`.

| Skill | What it does | Repository rules |
| --- | --- | --- |
| `assess-api` | Keeps the API area's consumer registry true to the API and its callers. | [REPOSITORY.md](../.agents/skills/assess-api/REPOSITORY.md) |
| `assess-audit` | Reviews every markdown file and keeps the roadmap, the architecture document and the spec ledger current. | [REPOSITORY.md](../.agents/skills/assess-audit/REPOSITORY.md) |
| `assess-feature-audit` | Finds dead code, unused features and stale items, and records them in the feature audit. | [REPOSITORY.md](../.agents/skills/assess-feature-audit/REPOSITORY.md) |
| `assess-features` | Keeps the feature catalogue, the route mirror and the tests mapped to features true to the product. | [REPOSITORY.md](../.agents/skills/assess-features/REPOSITORY.md) |
| `assess-platform-docs` | Drafts and refreshes the plain-language pages about the product. | [REPOSITORY.md](../.agents/skills/assess-platform-docs/REPOSITORY.md) |
| `assess-workspace` | Builds the About manifest and keeps the workspace's own description current. | [REPOSITORY.md](../.agents/skills/assess-workspace/REPOSITORY.md) |
| `document-repo` | Writes and refreshes this document set. | — |
| `todo` | Adds, plans, reprioritises and drops entries in the TODO list. | — |
| `wayfinder-onboard` | Installs the workspace in a repository and turns an area into a placeholder or back. | [REPOSITORY.md](../.agents/skills/wayfinder-onboard/REPOSITORY.md) |
