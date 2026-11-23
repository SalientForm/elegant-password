# assess-platform-docs in Elegant Passwords

The first run's proposal (2026-11-23), before its settings were in the config:

```text
platform-docs proposals — 0 pages in the format, 3 navigation labels, 3 pages to draft

judged: pages — each drafted page from the product's own text (labels, headings, empty states), opening with the draft placeholder
judged: areas['platform-docs'].directory — docs/platform, once the user asks for pages or the product has navigation to describe

draft: docs/platform/10-passwords.md — Passwords
draft: docs/platform/20-scoring.md — Scoring
draft: docs/platform/30-fun.md — Fun
```

## What was judged

- **Generated, not a placeholder:** the product has navigation to describe, the three header tabs of
  `src/App.tsx` (`PAGES`: Passwords, Scoring, Fun), which the hooks file's `navLabels` returns. `directory` is
  `docs/platform`, the default; `docs/platform/*.md` joins the `markdown` collection, and the folder has one directory
  review.
- **One page per header tab.** The Passwords page's columns (Options, Suggestions, Testing) and its sentence modes
  (Make up a sentence, Use my sentence) are sections of that page, not navigation of their own, so `navLabels` leaves
  them out and the Passwords page describes them.
- **Each page was drafted** from the app's own headings, labels and help text (`src/App.tsx`, `src/components/`) and
  opens with the draft placeholder until a person has read it against the running app.

## Readers

People choosing a password they will type by hand: no code, no file names, no component names.
