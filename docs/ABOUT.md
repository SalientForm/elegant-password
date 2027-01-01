# About Elegant Passwords

Reviewed: 2026-12-31

Elegant Passwords generates passwords that are hard to guess, easy to remember and fast to type: given a site's rules,
it suggests passwords that read as a sentence, each with an explanation of its strength, difficulty and memorability.
This repository holds the web app, the command line `tep` and the shared core they run on, which is also a library for
other products, `@salientform/elegant-passwords`; it is for anyone choosing a password, and for SalientForm's own products, Dossier first.

## State

- **Version:** 0.1.0 (`package.json`); no release tags.
- **Released or deployed:** the web app on GitHub Pages, https://salientform.github.io/elegant-password/, from every
  push to `main`; `tep` from a checkout (`pnpm link:cli`); the library is packed from a checkout (`pnpm pack:package`) and not on npm yet.
- **Licence:** MIT, copyright SalientForm ([LICENSE](../LICENSE)).

## The documents

Each name links its document; a placeholder file says so in its row.

| Document | Holds |
| --- | --- |
| [SKILLS.md](SKILLS.md) | the agent skills this repository keeps |
| [ARCHITECTURE.md](ARCHITECTURE.md) | how it is built: layout, stack, running it, deployment, planned migrations |
| [ROADMAP.md](ROADMAP.md) | planned work: milestones, phases and their order |
| [FEATURES.md](FEATURES.md) | what it does: a table of the feature catalogue, `docs/features/` |
| [TODO.md](TODO.md) | ideas, small items and known problems, with their workarounds |
| [COMPLETED.md](COMPLETED.md) | every item that was completed, promoted or dropped |
| [SETUP.md](SETUP.md) | how to install, configure, run, test, build and release it |

## Elsewhere

- [README.md](../README.md): what the app does in brief, how to run it, and where everything is. The detail is in
  the READMEs beside the code: `src/lib/`, `src/components/`, `src/state/`, `src/cli/` and `e2e/`.
- [algorithm-flow.md](algorithm-flow.md): every criterion mapped to the step that enforces it, and how a password is
  scored.
- [decisions.md](decisions.md): the design decisions, with why and when, kept current.
- The app: https://salientform.github.io/elegant-password/
