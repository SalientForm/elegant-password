# assess-audit in Elegant Passwords

The first run's proposal (2026-11-23), before its settings were in the config:

```text
audit proposals — 47 markdown files, 2 spec directories

| Setting | Proposed | From |
| --- | --- | --- |
| `areas.audit.specDirs` | `["docs/specs","docs/plans"]` | 2 documents with a spec or plan state |
| `areas.audit.phaseKinds` | `["feature","infrastructure","migration"]` | the defaults, the roadmap format's kinds |
| `areas.audit.todoAreas` | `["core","app","repo","cli"]` | the Area: values docs/TODO.md uses |
| `areas.audit.todoSources` | `["idea","dossier","user","audit:"]` | the Source: values of docs/TODO.md that are not paths |
| `areas.audit.ignore` | `[]` | no fixture or scratch directory holds markdown |

judged: areas.audit.linkExempt — no link is broken: leave it unset
```

## What was judged

- **All five settings as proposed**, written into `wayfinder/src/workspace.config.mts`. `ignore` and `linkExempt` are
  left unset (empty). Agents' scratch worktrees under `.claude/worktrees/` are ignored by git, so they never reach
  `git ls-files` and need no `ignore` entry.
- **TODO areas:** `core` is `src/lib/` (the engine, scoring and the config model), `app` the web app, `cli` `tep`, and
  `repo` the repository and its accounts (the npm organisation). **TODO sources:** `dossier` and `user` mark who asked
  for an entry (the old `TODO.md`'s "Asked for by Dossier" and "Asked for by the user" sections); `audit:<date>` an
  audit's leftover; `idea` everything else.
- **Roadmap:** the one active spec and plan (the core package) is EP-M1.1 under EP-M1, the outcome Dossier asked for.
  The other requested work has no spec yet, so it stays in the TODO list (EP-1 to EP-5) until it is planned.
- **This repository deletes a spec and its plan once built** (`docs/decisions.md`, opening): Completed rows name `—`
  where their spec is gone, and Implemented specs stays empty.

## Verifying

`pnpm workspace:check`, then `pnpm typecheck` and `pnpm test` (`src/workflows.test.ts` holds the CI steps, the check
among them).
