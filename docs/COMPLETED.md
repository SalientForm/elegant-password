# Completed

Reviewed: 2026-12-29
Old ids end at: EP-41

Every item that is no longer open, a row each: completed, promoted to another item, or dropped. The branch that closes
an item takes it off its list and adds its row at the end, in one commit. When two branches add a row, keep both.

| ID | Title | Outcome | Date | Reference | Note |
| --- | --- | --- | --- | --- | --- |
| EP-M1.1 | The core as an npm package, `@salientform/elegant-passwords`, with `tep`'s config (version 2) as the one configuration format for the web app, the CLI and the package | completed | 2026-12-08 | docs/decisions.md |  |
| EP-M1.2 | Auto draws its separator at random for each password, from the comfortable allowed symbols (never `@ ! \|`), and the bits count the draw | completed | 2026-12-10 | docs/decisions.md |  |
| EP-M1 | The core as a package | completed | 2026-12-10 |  |  |
| EP-M2.1 | A configuration library, loaded at startup: the word lists, swaps, keyboard layout, grammar, presets, scoring tables, limits, rules-text vocabulary and every sentence the app and `tep` say move into `src/catalog/`, JSON checked by a schema; every kind of swap is one generic model | completed | 2026-12-17 | docs/decisions.md |  |
| EP-M2 | Ready for other languages | completed | 2026-12-17 |  |  |
