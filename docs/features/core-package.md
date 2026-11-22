---
title: The core as a package
status: planned
summary: The shared core published as @salientform/elegant-passwords, configured by typing mode, site preset and overrides, for Dossier's password dialog.
specs: [docs/specs/2026-11-03-core-package-design.md]
roadmap: [EP-M1.1]
---

Not reachable yet: a library other products will import, starting with Dossier.

## What it does

A caller passes a typing mode, a site preset and only the values it overrides; the package resolves the rest from its
defaults, checks the result and returns its problems, never fixing them quietly. Its configuration is `tep`'s config
format, version 2, which the web app and the CLI also use.

## Edges

Publishing to npm is not decided yet (TODO EP-5).
