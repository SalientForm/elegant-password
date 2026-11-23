---
title: The core as a package
status: planned
summary: The core published as @salientform/elegant-passwords, configured by typing mode, site preset and overrides, for Dossier's password dialog.
specs: [docs/specs/2026-11-03-core-package-design.md]
roadmap: [EP-M1.1]
---

Planned: a caller such as Dossier will install the package and call it; it has no route.

## What it does

The package will let a caller state a typing mode, a site preset and only the values it overrides, and get back
suggestions with their scores, or the problems with its configuration, never fixed quietly. The config format `tep`
writes becomes the one configuration of the web app, the CLI and the package.

## Edges

Publishing to npm is still to be decided (EP-5).
