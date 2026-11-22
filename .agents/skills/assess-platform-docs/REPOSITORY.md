# assess-platform-docs in Elegant Passwords

The first run's proposal (2026-11-22, before the pages were drafted, `node .agents/skills/assess-platform-docs/scripts/propose.mjs`):

```text
platform-docs proposals — 0 pages in the format, 3 navigation labels, 3 pages to draft

judged: pages — each drafted page from the product's own text (labels, headings, empty states), opening with the draft placeholder
judged: areas['platform-docs'].directory — docs/platform, once the user asks for pages or the product has navigation to describe

draft: docs/platform/10-passwords.md — Passwords
draft: docs/platform/20-scoring.md — Scoring
draft: docs/platform/30-fun.md — Fun
```

## What was judged, and why

- **Generated, not a placeholder:** the product is a web app with navigation (the header's Passwords, Scoring and
  Fun, from `src/App.tsx`'s `PAGES`), so the area drafts one page per navigation item. The labels come from the hooks
  file's `navLabels`.
- **`directory`:** `docs/platform`, the default; the repository kept no plain-language pages before.
- **The pages** were drafted on 2026-11-22 from the product's own text: the headings and labels of `src/App.tsx` and
  `src/components/` (Presets, Site rules, Paste the site's rules, Swaps, Suggestions, My list, This session, Test a
  password; the Scoring page's sections; the Fun page's "Rebuild this app from two prompts") and the README's
  feature list. Each opens with the draft placeholder until a person has read it against the app.

## This repository's rules

- The readers are anyone making a password for a site: no knowledge of passwords or of the code is assumed.
- Verify with `pnpm workspace:check`, then read each page beside the app (`pnpm dev`, http://127.0.0.1:4270).
