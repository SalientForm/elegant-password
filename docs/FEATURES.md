# Features

Reviewed: 2026-11-22

What Elegant Passwords does for the people who use it. The feature catalogue, one file per feature in
[features/](features/), is the source of truth: the workspace's Features area renders it with the routes each feature
owns and the code it is built from. This is its table of contents.

| Feature | Status | What it does |
| --- | --- | --- |
| [Passwords](features/passwords.md) | live | The generator: a site's rules in, passwords that read as a sentence out, each with its scores, plus My list and the typing test. |
| [Scoring](features/scoring.md) | live | How Raw, Strength, the bits, the difficulty score and memorability are worked out, with the full rubric and time-to-guess tables. |
| [Fun](features/fun.md) | live | A full rebuild-the-app prompt, and one for the command line, generated from the live constants, to copy or download as markdown. |
| [tep, the command line](features/tep.md) | live | The same passwords and scores in a terminal, through the same core as the web app. |
| [The core as a package](features/core-package.md) | EP-M1.1 | The shared core published as `@salientform/elegant-passwords`, configured by typing mode, site preset and overrides. |
