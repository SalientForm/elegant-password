# Features

Reviewed: 2026-11-22

What Elegant Passwords does for the people who use it. The feature catalogue in [features/](features/), one file per
feature, is the source of truth, and the Engineering Workspace's Features area renders it; this table lists its files.
The README's "Features" and "Command line" sections say each in full.

| Feature | What it does | Catalogue file |
| --- | --- | --- |
| Passwords | The main page, where a site's rules go in and passwords that read as a sentence come out, each with its scores. | [passwords.md](features/passwords.md) |
| My list | The passwords the reader keeps, each with its hint, on the Passwords page's testing column. | [my-list.md](features/my-list.md) |
| Test a password | Type a password to have its typing timed and scored against the difficulty rubric, with its strength badges. | [test-a-password.md](features/test-a-password.md) |
| Scoring | How Raw, Strength, the bits, the difficulty score and memorability are worked out, with the full rubric and time-to-guess tables. | [scoring.md](features/scoring.md) |
| Fun | A full rebuild-the-app prompt and the command line's, generated from the live constants, with Copy and Download. | [fun.md](features/fun.md) |
| The tep command line | The same passwords in a terminal, made and scored by the shared core, with config files and a wizard. | [tep.md](features/tep.md) |
| The core as a package | Planned (EP-M1.1): the shared core published as `@salientform/elegant-passwords`, for Dossier's password dialog. | [core-package.md](features/core-package.md) |
