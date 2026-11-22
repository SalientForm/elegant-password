# About Elegant Passwords

Reviewed: 2026-11-22

Elegant Passwords generates passwords that are hard to guess, easy to remember and fast to type: enter a site's rules
and it suggests passwords that read as a sentence, with an explanation for each. It is for anyone making a password
for a site, in the browser or, with `tep`, in a terminal; Dossier v1 is to use its core for its own password dialog.
This repository holds the web app, the command line, the shared core they both run on, and the Engineering Workspace
that documents them.

## State

- **Version:** 0.1.0 (`package.json`), not tagged; there are no versioned releases.
- **Released or deployed:** the web app is published to GitHub Pages at https://salientform.github.io/elegant-password/ on every push to `main`; `tep` is built and linked from a checkout, not published.
- **Licence:** MIT, copyright SalientForm ([LICENSE](../LICENSE)).

## The documents

Each name links its document; a placeholder file says so in its row.

| Document | Holds |
| --- | --- |
| [SKILLS.md](SKILLS.md) | the agent skills this repository keeps |
| [ARCHITECTURE.md](ARCHITECTURE.md) | how it is built: layout, stack, running it, deployment, planned migrations |
| [ROADMAP.md](ROADMAP.md) | planned work: milestones, phases and their order |
| [FEATURES.md](FEATURES.md) | what it does, one section per feature |
| [TODO.md](TODO.md) | ideas and small items not yet planned |
| [SETUP.md](SETUP.md) | how to install, configure, run, test, build and release it |
| [ISSUES.md](ISSUES.md) | known problems and limits, with workarounds and what would fix them |

## Elsewhere

- [README.md](../README.md): what the app and `tep` do, feature by feature, how to use and deploy them, and the
  source layout.
- [decisions.md](decisions.md): the design decisions, with why, kept current.
- [algorithm-flow.md](algorithm-flow.md): every criterion mapped to the step that enforces it, with flowcharts.
- The Engineering Workspace (`pnpm workspace:dev`, http://127.0.0.1:4274): these documents, the specs and plans, the
  feature catalogue and the workspace's own record, as one app.
