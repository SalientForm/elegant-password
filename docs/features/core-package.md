---
title: The core as a package
status: planned
summary: src/lib published as @salientform/elegant-passwords, configured by typing mode, site preset and overrides.
specs: [docs/specs/2026-11-03-core-package-design.md]
roadmap: [EP-M1.1]
---

Planned: the roadmap's EP-M1.1, for Dossier's password dialog first. It has no route and no screen.

## What it does

Will let another app pass a typing mode, a site preset and only the values it overrides, and get suggestions, scores
and readings from the same core the web app and `tep` use, with `tep`'s config (version 2) as the one configuration
format.

## Edges

Publishing to npm is still the user's decision (the spec's §10).
