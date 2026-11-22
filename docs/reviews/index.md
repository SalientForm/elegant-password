---
reviewedAt: 2026-11-22
kinds:
  - id: documentation
    label: Documentation
  - id: spec
    label: Specs
  - id: plan
    label: Plans
  - id: config
    label: Agent & tooling config
documents:
  - id: readme
    title: README
    path: README.md
    description: What the app and tep do, how to use and deploy them, and the source layout.
  - id: about
    title: About
    path: docs/ABOUT.md
    description: What the repository is, its state, and where each document is.
  - id: architecture
    title: Architecture
    path: docs/ARCHITECTURE.md
    description: The layout, the stack summary, running it, deployment and the planned migrations.
  - id: roadmap
    title: Roadmap
    path: docs/ROADMAP.md
    description: Milestones and phases in likely order, the source for the Roadmap page.
  - id: setup
    title: Setup
    path: docs/SETUP.md
    description: Requirements, install, configure, run, test, build and release.
  - id: decisions
    title: Design decisions
    path: docs/decisions.md
    description: The decisions behind the app and tep, with why, kept current.
  - id: algorithm-flow
    title: Algorithm flow
    path: docs/algorithm-flow.md
    description: From site rules to a password, every criterion mapped to the step that enforces it.
---

# Reviews

One review per reviewed markdown file, kept here beside this index. Each review's name is its path: a review of
`README.md` is `README.review.md` under this folder, one of `docs/x.md` is `docs/x.review.md`, and a review of a whole
directory `docs/x/` is `docs/x/_directory.review.md`. This index holds the review date, the All markdowns sections and the Documentation
list. The format is defined in `@salientform/workspace-wayfinder`'s `docs/formats.md`.
