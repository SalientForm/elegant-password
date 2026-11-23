# assess-platform-docs in Elegant Passwords

The first run's proposal (2026-11-23), before any page existed:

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

Once drafted, it proposed `areas['platform-docs'].directory` = `"docs/platform"` (6 pages in the format).

## What was judged

- **Generated, not a placeholder:** the web app has navigation to describe, so the area is `docs/platform` with its
  `reviewedAt`.
- **The navigation labels** come from the hooks file's `navLabels` (`wayfinder/src/workspace.hooks.mjs`): the header's
  three pages (Passwords, Scoring, Fun, `PAGES` in `src/App.tsx`) and the phone bar's three column tabs (Options,
  Suggestions, Testing, `COLUMNS`), which are the main page's three columns.
- **Page order** differs from the proposal's file names: the three columns follow the Passwords page they belong to,
  left to right, then Scoring and Fun (`10-passwords`, `20-options`, `30-suggestions`, `40-testing`, `50-scoring`,
  `60-fun`), the order a reader meets them.
- **Sources** for the text: the headings, labels and hint text of `src/App.tsx` and `src/components/` (the Presets,
  Requirement options and Swaps panels, the sentence and suggestion cards, Test a password, My list, This session, the
  Scoring and Fun pages), and the README's feature list. Each page still opens with the draft placeholder until a
  person has read it against the app.
- **Readers** are people who use the app to make a password for a site: no code, no file names.
