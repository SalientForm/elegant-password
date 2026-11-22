# Skills

Reviewed: 2026-11-22

The agent skills this repository keeps: a skill is a written procedure an agent (or a person) follows for one kind
of task. Its own skills come first; the Workspace Wayfinder skills it installs are listed apart. Skills from a vendor,
a plugin or the user's machine are not listed here.

## Repository skills

> **Not generated yet.** No skill of this repository's own was found: `.agents/skills/` and `.claude/skills/` hold only the Workspace Wayfinder skills, and there is no `.opencode/skills/`.
> **To fill:** add a skill directory with a `SKILL.md` under `.agents/skills/`, then run `document-repo`.

## Wayfinder skills collection

Installed from `@salientform/workspace-wayfinder` by `pnpm skills:install`, which keeps them equal to the kit's;
this repository's own rules for one sit beside it in its `REPOSITORY.md`.

| Skill | What it does | Repository rules |
| --- | --- | --- |
| `assess-api` | Keeps the workspace's API area in step with the API's document and the code that calls it. | [REPOSITORY.md](../.agents/skills/assess-api/REPOSITORY.md) |
| `assess-audit` | Keeps the reviews, the specs' and plans' front matter, the roadmap and the architecture document true. | [REPOSITORY.md](../.agents/skills/assess-audit/REPOSITORY.md) |
| `assess-feature-audit` | Finds dead and unreachable code and records it in the feature audit. | [REPOSITORY.md](../.agents/skills/assess-feature-audit/REPOSITORY.md) |
| `assess-features` | Keeps the feature catalogue, the route mirror and the tests mapped to features in step with the product. | [REPOSITORY.md](../.agents/skills/assess-features/REPOSITORY.md) |
| `assess-platform-docs` | Keeps the plain-language pages about the product true to it. | [REPOSITORY.md](../.agents/skills/assess-platform-docs/REPOSITORY.md) |
| `assess-workspace` | Builds the About manifest and keeps the About area and its prose true. | [REPOSITORY.md](../.agents/skills/assess-workspace/REPOSITORY.md) |
| `document-repo` | Writes and refreshes the document set in `docs/`. | — |
| `todo` | Adds, lists, executes, plans and drops entries in the TODO list. | — |
| `wayfinder-onboard` | Installs Workspace Wayfinder in the repository and fits it to it. | [REPOSITORY.md](../.agents/skills/wayfinder-onboard/REPOSITORY.md) |
