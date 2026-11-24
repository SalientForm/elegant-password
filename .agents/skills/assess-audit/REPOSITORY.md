# assess-audit in Elegant Passwords

The first run's proposal (2026-11-23), before its settings were in the config:

```text
audit proposals — 47 markdown files, 2 spec directories

| Setting | Proposed | From |
| --- | --- | --- |
| `areas.audit.specDirs` | `["docs/specs","docs/plans"]` | 2 documents with a spec or plan state |
| `areas.audit.phaseKinds` | `["feature","infrastructure","migration"]` | the defaults, the roadmap format's kinds |
| `areas.audit.todoAreas` | `["core","repo","cli","app"]` | the Area: values docs/TODO.md uses |
| `areas.audit.todoSources` | `["idea","user"]` | the Source: values of docs/TODO.md that are not paths |
| `areas.audit.ignore` | `[]` | no fixture or scratch directory holds markdown |

judged: areas.audit.linkExempt — no link is broken: leave it unset
```

## What was judged, and why

- **Every proposed value was taken** into `areas.audit` (`wayfinder/src/workspace.config.mts`). `linkExempt` stays
  unset: no link is broken.
- **The TODO areas** are the repository's own layers: `core` (`src/lib`, shared by both front ends), `repo` (the
  repository, its packaging and its accounts), `cli` (`tep`, `src/cli`), `app` (the web app). `docs` was dropped from
  the template's list: no entry is about the documentation alone.
- **The TODO sources**: `user` for an entry the user asked for (the old list's "Asked for by the user" groups), `idea`
  for the rest. Dossier's asks are not TODO entries: they are the roadmap's EP-M1.
- **Agents' scratch worktrees** (`.claude/worktrees/`) are ignored by git, so `ignore` needs no entry for them.

## This repository's practice

- A spec and its plan are deleted once built, their decisions moved into `docs/decisions.md`, the README or
  `docs/algorithm-flow.md` (`docs/decisions.md`'s opening). So a shipped phase's Completed row has `—` for its spec
  and plan, and the Implemented specs page stays empty.
- Verify with `pnpm typecheck` and `pnpm test` beside `pnpm workspace:check`.
