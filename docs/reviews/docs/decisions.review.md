---
path: docs/decisions.md
kind: documentation
lastModified: 2026-11-23
verdict: partially-stale
tracked: [EP-M1.1, EP-17, EP-19, EP-21, EP-23, EP-24, EP-30]
---

## Stale content

"The command line" still names the typing mode's flag `--mode`, which P3 of the core package's plan renamed `--typing-mode` (verified in `src/cli/flagList.ts`), and "Config files" does not yet describe config version 2 (`app-mode`, `typing-mode`). Its mentions of the TODO list point at `docs/TODO.md` and its ids since the onboarding moved it.

## Future content

P8 of the core package's plan rewrites "Config files" and "One core, two front ends"; the deferred decisions it names are TODO entries (the clipboard, letter pairs, a CLI with no dependencies, the saved list, a worker, splitting the large modules).

## Recommendation

Keep it as the decisions' record, and update the command line's sections when P8 lands.
