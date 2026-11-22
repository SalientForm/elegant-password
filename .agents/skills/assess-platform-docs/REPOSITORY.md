# assess-platform-docs in Elegant Passwords

The first run's proposal (2026-11-22, `node .agents/skills/assess-platform-docs/scripts/propose.mjs`), before any page
existed, printed no table:

```text
platform-docs proposals — 0 pages in the format, 3 navigation labels, 3 pages to draft

judged: pages — each drafted page from the product's own text (labels, headings, empty states), opening with the draft placeholder
judged: areas['platform-docs'].directory — docs/platform, once the user asks for pages or the product has navigation to describe

draft: docs/platform/10-passwords.md — Passwords
draft: docs/platform/20-scoring.md — Scoring
draft: docs/platform/30-fun.md — Fun
```

## What was judged

- **Generated, not a placeholder:** the web app has navigation to describe, its three pages (Passwords, Scoring, Fun),
  so `areas['platform-docs']` is `directory: 'docs/platform'` with its `reviewedAt`.
- **The pages** were drafted from the app's own text: the page links in `src/App.tsx` (`PAGES`, read by the hooks
  file's `navLabels`), the column and card headings in `src/App.tsx` and `src/components/`, the Scoring page's
  headings (`src/components/ScoringPage.tsx`) and the Fun page's (`src/components/FunPage.tsx`). Each opens with the
  draft placeholder until a person has read it against the app.
- **Readers:** anyone making a password, not engineers. No code, file names or component names on the pages.

## Verifying

```bash
node .agents/skills/assess-platform-docs/scripts/check-platform-docs.mjs
pnpm workspace:dev   # http://127.0.0.1:4274/platform-docs, every page
```
