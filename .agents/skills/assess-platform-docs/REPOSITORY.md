# assess-platform-docs in Elegant Passwords

The first run's proposal (2026-11-23), before its settings were in the config. It prints no settings table, only its
summary and notes:

```text
platform-docs proposals — 0 pages in the format, 6 navigation labels, 6 pages to draft

judged: pages — each drafted page from the product's own text (labels, headings, empty states), opening with the draft placeholder
judged: areas['platform-docs'].directory — docs/platform, once the user asks for pages or the product has navigation to describe

draft: docs/platform/10-passwords.md — Passwords
draft: docs/platform/20-scoring.md — Scoring
draft: docs/platform/30-fun.md — Fun
draft: docs/platform/40-options.md — Options
draft: docs/platform/50-suggestions.md — Suggestions
draft: docs/platform/60-testing.md — Testing
```

## What was judged, and why

- **The area is generated**, not a placeholder: the product has navigation to describe, its three pages (Passwords,
  Scoring, Fun) chosen from the URL's hash in `src/App.tsx`. `directory` is `docs/platform`, the skill's default: the
  repository had no plain-language pages.
- **Three pages, not six.** Options, Suggestions and Testing are the Passwords page's three columns (the tabs a narrow
  screen shows), not pages of their own, so each is a section of `10-passwords.md`: a label needs a mention, not a
  page (Workflow step 1).
- **Each page opens with the draft placeholder** until a person has read it against the product.

## This repository's practice

- The navigation labels come from the hooks file (`wayfinder/src/workspace.hooks.mjs`, `navLabels`): the `PAGES` and
  `COLUMNS` arrays in `src/App.tsx`.
- The readers are anyone choosing a password: write for them, never about the code.
- The product's own text is in `src/App.tsx`, `src/components/` (the headings and hints) and the README's "Features".
