# assess-audit in Elegant Passwords

The first run's proposal (2026-11-23), before its settings were in the config:

```text
audit proposals — 47 markdown files, 2 spec directories

| Setting | Proposed | From |
| --- | --- | --- |
| `areas.audit.specDirs` | `["docs/specs","docs/plans"]` | 2 documents with a spec or plan state |
| `areas.audit.phaseKinds` | `["feature","infrastructure","migration"]` | the defaults, the roadmap format's kinds |
| `areas.audit.todoAreas` | `["core","app","repo","cli"]` | the Area: values docs/TODO.md uses |
| `areas.audit.todoSources` | `["idea","dossier","user","audit"]` | the Source: values of docs/TODO.md that are not paths |
| `areas.audit.ignore` | `[]` | no fixture or scratch directory holds markdown |

judged: areas.audit.linkExempt — no link is broken: leave it unset
```

## What was judged

- **Written as proposed:** `specDirs`, `phaseKinds`, `todoAreas` and `todoSources`. `ignore` is left unset (its default
  is none, the same as the proposal), and so is `linkExempt`: no link is broken.
- **The TODO areas** are this repository's parts: `core` (`src/lib/`, the shared core), `app` (the web app), `cli`
  (`tep`) and `repo` (the repository and its tooling). **The TODO sources** say who asked: `dossier` (Dossier, which
  uses the core for its password dialog), `user`, `audit` (the 2026-10-20 audit and its 2026-10-22 follow-up, whose ids
  such as L16 name items in `docs/decisions.md`) and `idea`.
- **The roadmap** has one milestone, EP-M1 (the core as a package), from the one open spec and plan. The other two
  items Dossier asked for (Auto's random separator, one sentence mode) were decided by the user but have no deciding
  document of their own, so they stay TODO entries (EP-1, EP-2) until a spec plans them.
- **Built specs are deleted here** (`docs/decisions.md`, its opening): once a spec is built, what remains accurate goes
  into the README, `docs/decisions.md` or `docs/algorithm-flow.md`, and the spec and its plan are deleted. So the
  Implemented page stays empty. A Completed row's Spec / plan cell must name a path that exists (the audit check
  fails otherwise), so a shipped phase's row leaves the cell empty once its spec and plan are deleted.

## Verification

`pnpm workspace:check`, `pnpm typecheck` and `pnpm test` (`src/workflows.test.ts` holds the CI steps, the workspace
check among them).
