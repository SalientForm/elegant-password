---
title: The core as a package
status: planned
summary: The shared core published as @salientform/elegant-passwords, configured by typing mode, site preset and overrides.
specs: [docs/specs/2026-11-03-core-package-design.md]
roadmap: [EP-M1.1]
---

Planned: a library for other products (Dossier first), with no screen of its own.

## What it does

A caller passes a typing mode, a site preset and only the values it overrides; the package resolves and checks them
and returns the passwords or the problems. `tep`'s config format (version 2) becomes the one configuration of the web
app, the CLI and the package.
