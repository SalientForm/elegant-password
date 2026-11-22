# assess-audit in Elegant Passwords

The first run's proposal (`node .agents/skills/assess-audit/scripts/propose.mjs`, 2026-11-22), written into
`wayfinder/src/workspace.config.mts` `areas.audit` as proposed:

| Setting | Proposed | From |
| --- | --- | --- |
| `areas.audit.specDirs` | `["docs/specs","docs/plans"]` | 2 documents with a spec or plan state |
| `areas.audit.phaseKinds` | `["feature"]` | the Kind: values docs/ROADMAP.md uses |
| `areas.audit.todoAreas` | `["app","repo","core","cli"]` | the Area: values docs/TODO.md uses |
| `areas.audit.todoSources` | `["idea","dossier","user","audit:"]` | the Source: values of docs/TODO.md that are not paths |
| `areas.audit.ignore` | `[]` | no fixture or scratch directory holds markdown |

## Judged

- **`linkExempt`**: left unset; the script found no broken link.
- **`idPrefix` `EP`**: the initials of the product, Elegant Passwords (the remote is `elegant-password`).
- **TODO areas**: `core` is `src/lib/` (the shared core and, soon, the package), `cli` is `tep` (`src/cli/`), `app` the
  web app (`src/components/`, `src/state/`), `repo` the repository and its accounts (the npm organisation). No `docs`
  area: no entry is about the documents.
- **TODO sources**: `dossier` and `user` say who asked, as the old root `TODO.md` grouped them; `audit:` takes the
  audit finding (`audit:L16`) or the audit's date (`audit:2026-10-20`); the CLI decisions to revisit name
  `docs/decisions.md`, where the design is.
- **The roadmap**: one milestone, EP-M1, from the core package's spec and plan, the only open specs and plans. The
  other items of the old TODO list have no deciding document, so they stay in the TODO list.
- **Reviews**: a directory review covers `.agents/skills/` (kind `config`); every other tracked markdown file has its
  own. The Documentation list holds the document set's entry points and the two long-lived design documents.

## Verifying

`pnpm workspace:check`, then `pnpm typecheck` and `pnpm test` (the README's "Use" lists the repository's checks).
