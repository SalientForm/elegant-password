---
title: The core as a package
status: planned
summary: The core published as @salientform/elegant-passwords, configured by typing mode, site preset and overrides.
specs: [docs/specs/2026-11-03-core-package-design.md]
roadmap: [EP-M1.1]
---

Planned: for Dossier's password dialog and any other caller, as a library rather than an app.

## What it does

A caller states a typing mode, a site preset and only the values it overrides; the package resolves and checks the
result and returns the problems, never fixing them quietly. `tep`'s config is its one configuration format.

## Edges

Publishing is still to be decided; until then a caller uses the packed tarball or a `file:` path.
