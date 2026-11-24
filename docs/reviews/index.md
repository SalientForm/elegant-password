---
reviewedAt: 2026-11-23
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
    description: What the repository is and how to set it up.
  - id: architecture
    title: Architecture
    path: docs/ARCHITECTURE.md
    description: The stack summary and the planned migrations.
  - id: roadmap
    title: Roadmap
    path: docs/ROADMAP.md
    description: Milestones and phases in likely order, the source for the Roadmap page.
  - id: setup
    title: Setup
    path: docs/SETUP.md
    description: How to install, configure, run, test, build and deploy it.
  - id: decisions
    title: Design decisions
    path: docs/decisions.md
    description: The design decisions behind the app and tep, with why, kept current.
  - id: algorithm-flow
    title: Algorithm flow
    path: docs/algorithm-flow.md
    description: Every criterion mapped to the step that enforces it, with flowcharts.
  - id: core-package
    title: The core as a package (spec)
    path: docs/specs/2026-11-03-core-package-design.md
    description: The core as @salientform/elegant-passwords, and tep's config as the one format.
---

# Reviews

One review per reviewed markdown file, kept here beside this index. Each review's name is its path: a review of
`README.md` is `README.review.md` under this folder, one of `docs/x.md` is `docs/x.review.md`, and a review of a whole
directory `docs/x/` is `docs/x/_directory.review.md`. This index holds the review date, the All markdowns sections and the Documentation
list. The format is defined in `@salientform/workspace-wayfinder`'s `docs/formats.md`.
