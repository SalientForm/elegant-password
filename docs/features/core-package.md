---
title: The core as a package
status: planned
summary: The shared core published as @salientform/elegant-passwords, configured by typing mode, site preset and overrides, for Dossier's password dialog.
specs: [docs/specs/2026-11-03-core-package-design.md]
roadmap: [EP-M1.1]
---

Planned: not reachable yet. Dossier would import it in its own password dialog.

## What it does

A caller passes the typing mode, the site preset and only the values it overrides; the package fills in the rest,
checks the result and returns the problems, never fixing them quietly. `tep`'s config format becomes the one
configuration format of the web app, the CLI and the package.
