# Features

Reviewed: 2026-11-22

What Elegant Passwords does for the people who use it. The feature catalogue in [features/](features/) is the source
of truth, one file per feature, maintained by `assess-features` and shown in the Engineering Workspace's Features
area; this table lists it. The README's "Features" section has every detail.

| Feature | Status | What it does |
| --- | --- | --- |
| [Passwords](features/passwords.md) | live | Enter a site's rules and get passwords that read as a sentence, with their scores and why; keep them in My list and practise typing them. |
| [Scoring](features/scoring.md) | live | How Raw, Strength, the bits, the difficulty score and memorability are worked out, with the full rubric and time-to-guess tables. |
| [Fun](features/fun.md) | live | A full rebuild-the-app prompt, generated from the live constants, to read, copy or download as markdown. |
| [tep, the command line](features/tep.md) | live | The same passwords in a terminal; `tep g` generates them from a config file and flags, and `tep config` writes the config through a few questions. |
| [The shared core](features/engine.md) | live | Every algorithm, rule, preset, label and reading, once, in plain TypeScript that both the web app and `tep` run on. |
| [The core as a package](features/core-package.md) | planned (EP-M1.1) | The shared core published as `@salientform/elegant-passwords`, configured by typing mode, site preset and overrides, for Dossier's password dialog. |
