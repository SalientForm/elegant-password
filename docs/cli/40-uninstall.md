---
title: Uninstall
order: 40
summary: tep uninstall removes the links that put tep on your PATH, after asking.
command: tep uninstall
---

```sh
tep uninstall [--yes | -y]
```

`tep uninstall` removes the links that put `tep` on your PATH: each `tep` in `$TEP_BIN_DIR`, `~/.local/bin` or a
directory on the PATH that links to a built `tep` (as `pnpm link:cli` makes). It lists them and asks first; `--yes`
skips the question.

- Without a terminal to ask at, it needs `--yes` (otherwise exit 2).
- A link it could not remove is exit 1.
- The checkout and its build stay: `pnpm link:cli` there puts `tep` back. Delete the checkout to remove the rest.

`pnpm unlink:cli`, run in the checkout, removes just the link `pnpm link:cli` made, without asking.
