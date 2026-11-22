# Skills

Reviewed: 2026-11-22

The agent skills this repository keeps: a skill is a written procedure an agent (or a person) follows for one kind
of task. Its own skills come first; the Workspace Wayfinder skills it installs are listed apart. Skills from a vendor,
a plugin or the user's machine are not listed here. The people of this repository use Claude Code, which reads the
skills through the links in `.claude/skills/`, and Codex, which reads `.agents/skills/`.

## Repository skills

> **Not generated yet.** This repository keeps no skill of its own: `.agents/skills/` and `.claude/skills/` hold only the Workspace Wayfinder skills, and there is no `.opencode/skills/`.
> **To fill:** write a skill of the repository's own in `.agents/skills/<name>/SKILL.md`, then run `document-repo`.

## Wayfinder skills collection

Installed from `@salientform/workspace-wayfinder` by `pnpm skills:install`, which keeps them equal to the kit's;
this repository's own rules for one sit beside it in its `REPOSITORY.md`.

| Skill | What it does | Repository rules |
| --- | --- | --- |
| `assess-api` | Builds and checks the API area's consumer registry against the API and its callers. | [REPOSITORY.md](../.agents/skills/assess-api/REPOSITORY.md) |
| `assess-audit` | Reviews every markdown file and keeps the roadmap, the architecture document and the spec ledger true. | [REPOSITORY.md](../.agents/skills/assess-audit/REPOSITORY.md) |
| `assess-feature-audit` | Finds dead code, unused features and stale items, and records them in the feature audit. | [REPOSITORY.md](../.agents/skills/assess-feature-audit/REPOSITORY.md) |
| `assess-features` | Keeps the feature catalogue, the route mirror and the tests mapped to features true to the product. | [REPOSITORY.md](../.agents/skills/assess-features/REPOSITORY.md) |
| `assess-platform-docs` | Drafts and refreshes the plain-language pages about the product. | [REPOSITORY.md](../.agents/skills/assess-platform-docs/REPOSITORY.md) |
| `assess-workspace` | Builds the About manifest and keeps the About area true to the config and the skills. | [REPOSITORY.md](../.agents/skills/assess-workspace/REPOSITORY.md) |
| `document-repo` | Writes and refreshes this document set. | — |
| `todo` | Adds, plans and drops entries in the TODO list. | — |
| `wayfinder-onboard` | Installs Workspace Wayfinder in a repository and turns an area into a placeholder or back. | [REPOSITORY.md](../.agents/skills/wayfinder-onboard/REPOSITORY.md) |
