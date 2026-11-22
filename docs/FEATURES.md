# Features

Reviewed: 2026-11-22

What Elegant Passwords does for the people who use it. The feature catalogue in [features/](features/) is the source
of truth, one file per feature, shown in the workspace's Features area; this is its table. The README's "Features"
and "Command line" sections ([README.md](../README.md)) describe each in full.

| Feature | Status | What it does |
| --- | --- | --- |
| [Passwords](features/passwords.md) | live | Suggests sentence passwords that fit a site's rules and are fast to type, with a password tester and My list. |
| [Scoring](features/scoring.md) | live | Explains how Raw, Strength, bits, zxcvbn, difficulty and memorability are worked out, from the core's own figures. |
| [Fun](features/fun.md) | live | Two generated prompts that describe the whole app and tep, to rebuild them with an AI coding assistant. |
| [tep, the command line](features/tep.md) | live | Generates and explains passwords from the terminal with the same engine, from flags or a tep.yml written by its wizard. |
| [The core as a package](features/core-package.md) | EP-M1.1 | src/lib published as @salientform/elegant-passwords, configured by typing mode, site preset and overrides. |
