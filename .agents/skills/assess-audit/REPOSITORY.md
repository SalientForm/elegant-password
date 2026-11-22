# assess-audit in Elegant Passwords

The first run's proposal (2026-11-22, `node .agents/skills/assess-audit/scripts/propose.mjs`):

| Setting | Proposed | From |
| --- | --- | --- |
| `areas.audit.specDirs` | `["docs/specs","docs/plans"]` | 2 documents with a spec or plan state |
| `areas.audit.phaseKinds` | `["feature","infrastructure","migration"]` | the defaults, the roadmap format's kinds |
| `areas.audit.todoAreas` | `["app","repo","core","cli"]` | the Area: values docs/TODO.md uses |
| `areas.audit.todoSources` | `["idea","dossier","user","audit:"]` | the Source: values of docs/TODO.md that are not paths |
| `areas.audit.ignore` | `[]` | no fixture or scratch directory holds markdown |

judged: areas.audit.linkExempt — no link is broken: leave it unset

## What was judged, and why

- **Written as proposed:** `specDirs` (the defaults, written out), `phaseKinds` (the defaults: the one phase, EP-M1.1,
  is a feature), `todoAreas` and `todoSources`. `ignore` is empty and left unset.
- **TODO areas:** `core` is `src/lib`, the engine both front ends share (and the package EP-M1.1 makes of it); `app`
  the web app; `cli` `tep`; `repo` the repository, its tooling and its accounts. The template's `docs` was dropped: no
  entry uses it.
- **TODO sources:** `dossier` for what Dossier v1 asked for (it uses the core for its password dialog), `user` for
  what the user asked for, `audit:<date>` for what an audit of the repository left open, and `idea` for the rest.
- **The roadmap:** the active spec and plan (the core as a package) are EP-M1.1, in progress since P1 and P2 of the
  plan are merged. The specs and plans built before the roadmap were deleted once built (their decisions are in
  `docs/decisions.md`), so Completed starts empty. The other two of Dossier's asks and the user's asks have no
  deciding document yet and stay TODO entries.
- **`linkExempt`:** unset; no link is broken.

## This repository's rules

- Verify with `pnpm workspace:check`, `pnpm typecheck` and `pnpm test`.
- An id another repository owns keeps its own form (Dossier's `docs/TODO.md` #19, quoted in the core package's spec).
