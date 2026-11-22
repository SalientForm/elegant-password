---
title: Features
summary: Every feature of Elegant Passwords, with the page it owns, the specs behind it, the code it is built from and what the catalogue misses.
---

# Features

## What Features answers

Features answers "what does the product do, and where is each part of it built?" Every feature has a page: what it
does and where its edges are, the page of the web app it owns, its Platform section, the specs and roadmap phases
behind it, and the source files it is built from. The catalogue is one markdown file per feature, so the prose sits
next to the facts and changes in the same commit as the code.

Elegant Passwords has three pages (Passwords, Scoring and Fun), each a feature, and two features without a page: `tep`,
the command line, which its users reach from a terminal, and the core as a package, planned on the roadmap.

## How to read Features

The sidebar's first section holds **All features**, a table of every feature with its status, its page and its
number of source files, then **Tests** and **Gaps**. Below it, one section per status lists the features by name: Live
features are in use (a page with its link in the header, or the command line), and Planned ones are roadmap work with
no screen yet.

The tests are not listed here yet. The workspace reads test files with the TypeScript 5 compiler, and this repository
is on TypeScript 7, which has none, so **Tests** shows why instead of the list, and no feature page lists its tests.
Coverage is not measured either: no test run writes a coverage summary yet, so a feature's coverage reads "Not
measured".

**Gaps** shows what the catalogue leaves out: product pages no feature owns, globs that match nothing, and source
files under `src` that no feature claims. Unowned pages and empty globs fail the check; the rest are lists to work
through, not errors. The **Sources** section of a feature page lists each glob with the files it matches when the
workspace was built.

The reviewed date in the sidebar is the last time the catalogue was checked against the product. The directory, the
date and the source roots are set in the workspace config (`areas.features`), and the mirror of the web app's pages
every feature's routes are checked against is `productRoutes`. A feature file with a missing field or an unknown route
stops the workspace from loading until it is fixed. The `assess-features` skill maintains the catalogue and the mirror.
