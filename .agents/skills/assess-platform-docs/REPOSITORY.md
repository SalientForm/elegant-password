# assess-platform-docs in Elegant Passwords

The first run's proposal (`node .agents/skills/assess-platform-docs/scripts/propose.mjs`, 2026-11-22): 0 pages in the
format, 3 navigation labels, 3 pages to draft (`docs/platform/10-passwords.md`, `20-scoring.md`, `30-fun.md`).

## Judged

- **`directory`**: `docs/platform`, the skill's default; the repository kept no plain-language pages before.
- **The pages**: one per item of the header's navigation (Passwords, Scoring, Fun, the hooks file's `navLabels`), each
  drafted from the product's own text: the headings and buttons of `src/App.tsx` and the page components. Each opens
  with the draft placeholder until a person has read it against the app.
- **The readers**: anyone choosing a password, not engineers; no file names, no code.

## Verifying

`node .agents/skills/assess-platform-docs/scripts/check-platform-docs.mjs`, then `pnpm workspace:check`.
