# assess-platform-docs in Elegant Passwords

The first run's proposal (`node .agents/skills/assess-platform-docs/scripts/propose.mjs`, 2026-11-22):

```text
platform-docs proposals — 0 pages in the format, 3 navigation labels, 3 pages to draft

judged: pages — each drafted page from the product's own text (labels, headings, empty states), opening with the draft placeholder
judged: areas['platform-docs'].directory — docs/platform, once the user asks for pages or the product has navigation to describe

draft: docs/platform/10-passwords.md — Passwords
draft: docs/platform/20-scoring.md — Scoring
draft: docs/platform/30-fun.md — Fun
```

## Judged

- **The area is generated, in `docs/platform`.** The product is a public web app with its own navigation (the page
  links Passwords, Scoring and Fun, read by the hooks file's `navLabels` from `src/App.tsx`), and its readers are
  people choosing a password, not engineers. Nobody asked for the pages by name: the onboarding (2026-11-22) chose to
  draft them, from the app's headings and labels and the README's descriptions, since the README is written for
  developers as well.
- **Readers**: anyone choosing a password they will have to type and remember. No code, file paths or settings names.
- Each page opens with the draft placeholder until a person has read it against the app.
