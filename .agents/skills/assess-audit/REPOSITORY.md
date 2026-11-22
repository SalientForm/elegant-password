# assess-audit in Elegant Passwords

The first run's proposal (`node .agents/skills/assess-audit/scripts/propose.mjs`, 2026-11-22):

| Setting | Proposed | From |
| --- | --- | --- |
| `areas.audit.specDirs` | `["docs/specs","docs/plans"]` | 2 documents with a spec or plan state |
| `areas.audit.phaseKinds` | `["feature"]` | the Kind: values docs/ROADMAP.md uses |
| `areas.audit.todoAreas` | `["app","repo","core","cli"]` | the Area: values docs/TODO.md uses |
| `areas.audit.todoSources` | `["idea","dossier","user","audit"]` | the Source: values of docs/TODO.md that are not paths |
| `areas.audit.ignore` | `[]` | no fixture or scratch directory holds markdown |

judged: areas.audit.linkExempt — no link is broken: leave it unset

## Judged

- **`phaseKinds` keeps `infrastructure` and `migration`** beside the `feature` the roadmap uses today: the deploy, CI and
  the planned package build are infrastructure work this repository plans, and the zxcvbn-ts merge (EP-4) would be a
  migration once planned.
- **TODO areas**: `core` is `src/lib` (the shared core and the package to be), `app` the web app, `cli` is `tep`,
  `repo` the repository and its tooling (npm, CI).
- **TODO sources**: `dossier` for what Dossier asked for, `user` for what the user asked for, `audit` for the items
  the 2026-10-20 and 2026-10-21 audits left open (their checklists are deleted; `docs/decisions.md` records their
  decisions), `idea` for the future considerations nobody asked for by name. A source that is a file names it
  (`docs/decisions.md` for `tep`'s decisions to revisit).
- **Specs are deleted once built** (`docs/decisions.md`, decided 2026-10-21): their decisions move into the README,
  `docs/decisions.md` or `docs/algorithm-flow.md`. So the roadmap's Completed table starts empty and a shipped phase's
  row names a spec that may no longer exist; the Implemented specs page stays empty.
- **`linkExempt`** is unset: every link resolves.
