# Skills

Reviewed: 2027-01-01

The agent skills this repository keeps: a skill is a written procedure an agent (or a person) follows for one kind
of task. This repository keeps no skills of its own; the Workspace Wayfinder skills it installs are listed below.
Skills from a vendor, a plugin or the user's machine are not listed here.

## Wayfinder skills collection

Installed from `@salientform/workspace-wayfinder` by `pnpm -C workspace sync`, which keeps them equal to the kit's;
this repository's own rules for one sit beside it in its `REPOSITORY.md`.

| Skill | What it does | Repository rules |
| --- | --- | --- |
| `assess-api` | Builds the API area's consumer registry from an OpenAPI document. Not used here: the area is left out, as there is no HTTP API. | — |
| `assess-audit` | Reviews the markdown files, keeps the architecture document's stack and the spec ledger true, and runs the audit check. | [REPOSITORY.md](../.agents/skills/assess-audit/REPOSITORY.md) |
| `assess-cli` | Writes and checks the command line's pages (`docs/cli/`), each held to its command's own help. | [REPOSITORY.md](../.agents/skills/assess-cli/REPOSITORY.md) |
| `assess-css` | Measures the CSS and HTML user interface against the CSS standard, as advice; not run here yet. | — |
| `assess-feature-audit` | Finds dead code, unused exports and orphaned features, and keeps the feature audit. | [REPOSITORY.md](../.agents/skills/assess-feature-audit/REPOSITORY.md) |
| `assess-features` | Builds the feature catalogue (`docs/features/`), the route mirror and the tests mapped to features, and names each feature's technical READMEs. | [REPOSITORY.md](../.agents/skills/assess-features/REPOSITORY.md) |
| `assess-platform-docs` | Drafts and refreshes plain-language pages about the product (`docs/platform/`). | [REPOSITORY.md](../.agents/skills/assess-platform-docs/REPOSITORY.md) |
| `assess-ui-gaps` | Finds product UI built by hand that a shared component should replace; not run here yet. | — |
| `assess-workspace` | Builds the About manifest and keeps the About area true to the config, the checks and the skills. | [REPOSITORY.md](../.agents/skills/assess-workspace/REPOSITORY.md) |
| `document-repo` | Writes and refreshes the eight documents of the document set in `docs/`. | — |
| `roadmap` | Adds, reorders, ships and drops phases and milestones in `docs/ROADMAP.md`, and keeps the log, `docs/COMPLETED.md`. | — |
| `spec-and-plan` | Writes, updates and closes a spec or a plan in `docs/specs/` and `docs/plans/`. | — |
| `todo` | Adds, lists, reorders, plans and drops entries in `docs/TODO.md`, known problems included. | — |
| `wayfinder-onboard` | Installs the workspace, or turns an area into a placeholder, leaves it out or brings it back. | [REPOSITORY.md](../.agents/skills/wayfinder-onboard/REPOSITORY.md) |
| `wayfinder-refresh` | Brings the workspace up to date with the repository after a merge, area by area. | — |
