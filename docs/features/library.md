---
title: Library
status: live
summary: '@salientform/elegant-passwords, the core other projects build on: generate and score passwords, configured by typing mode, site preset and overrides in the same config format as tep.'
sources: [src/lib/index.ts, 'src/lib/config/**', src/lib/zxcvbnEntry.ts, src/lib/README.md, 'packages/core/**', 'src/catalog/**', src/lib/catalog.ts, 'src/lib/messages.*', src/test.setup.ts]
readmes: [packages/core/README.md, src/lib/README.md, src/catalog/README.md]
tests: [src/lib/package.test.ts, src/lib/domains.test.ts]
roadmap: [EP-M1.1]
---

The engine, for developers who want these passwords inside their own product.

## Why it exists

Any product that asks its users to set a password could offer them a good one. Building a generator and an honest
scorer is a project of its own, and a second implementation would drift from this one. Dossier v1 already builds its
password dialog on the core.

## What the user wants from it

Here the user is a developer:

- Two calls that do the job: make passwords for a set of rules, and score any password.
- The same rules, presets and typing modes as the app and the command line, in the same configuration format.
- Results identical to the app's, so their users see the scores they would see here.
- A small footprint: the large word lists load only if they ask for that second opinion.

## What using it is like

Import the package, pass it the site's rules or a preset, and get back suggestions with their scores, ready to show. It is not on npm yet, so today it is installed from a tarball packed in a checkout, or from the checkout's folder.
