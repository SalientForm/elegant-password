# assess-audit in Elegant Passwords

The first run's proposal (2026-11-22, `node .agents/skills/assess-audit/scripts/propose.mjs`), written into
`areas.audit` in `wayfinder/src/workspace.config.mts`:

| Setting | Proposed | From |
| --- | --- | --- |
| `areas.audit.specDirs` | `["docs/specs","docs/plans"]` | 2 documents with a spec or plan state |
| `areas.audit.phaseKinds` | `["feature","infrastructure","migration"]` | the defaults, the roadmap format's kinds |
| `areas.audit.todoAreas` | `["core","repo","cli","app"]` | the Area: values docs/TODO.md uses |
| `areas.audit.todoSources` | `["idea","dossier","user","audit"]` | the Source: values of docs/TODO.md that are not paths |
| `areas.audit.ignore` | `[]` | no fixture or scratch directory holds markdown |

judged: `areas.audit.linkExempt` — no link is broken: left unset.

## What was judged

- **TODO areas** name the repository's parts: `core` (`src/lib`, the shared engine and the coming package), `app` (the
  web app), `cli` (`tep`) and `repo` (the repository, its accounts and tooling). No `docs` area: no TODO entry is about
  the documentation alone yet; add it to `todoAreas` when one is.
- **TODO sources** say who asked: `dossier` (Dossier's requests of 2026-10-22), `user` (the user's own), `audit` (the
  2026-10-20/21 audits, whose ids such as L16 are named in the entry), `idea` (the future considerations). EP-6 cites
  `docs/decisions.md`, where its decisions are recorded.
- **The roadmap** has one milestone, EP-M1, from the core package's spec (under review) and plan (draft; P1 and P2
  built), so its phase EP-M1.1 is `in progress`. Dossier's other two requests (EP-1, EP-2) stay TODO entries: no spec
  or plan decides them yet.
- **Reviews**: `README.md` and `docs/decisions.md` are `partially-stale`: the config model moved to `src/lib/config/`
  in P1 of the core package plan, and the plan's P8 updates both.

## Verifying

```bash
node .agents/skills/assess-audit/scripts/check-audit-registries.mjs
pnpm workspace:check
pnpm typecheck && pnpm test
```
