---
title: The core as a package
status: planned
summary: The shared core published as @salientform/elegant-passwords, configured by typing mode, site preset and overrides, for Dossier's password dialog.
specs: [docs/specs/2026-11-03-core-package-design.md]
roadmap: [EP-M1.1]
---

Not reachable yet: the package is being built (EP-M1.1).

## What it does

A caller states a typing mode, a site preset and only the values it overrides; everything left out takes the
package's default, and the problems come back to the caller, never fixed quietly. `tep`'s config (version 2) becomes
the one configuration format of the web app, the CLI and the package.

## Edges

Whether and when to publish to npm is still open.
