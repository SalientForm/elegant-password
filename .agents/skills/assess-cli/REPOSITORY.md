# Assess CLI: Elegant Passwords

## Rules

- **The commands with a page** are `tep`'s: `tep g`, `tep config` and `tep uninstall`. The overview has what they share, `tep help`
  and `tep --version`, and how to install.
- **No page** for the package scripts that take arguments. `pnpm link:cli` and `pnpm unlink:cli` only put `tep` on the PATH and take
  it off: they are on the overview and on `tep uninstall`'s page. `pnpm test:titles`, `pnpm stats` and `pnpm common:passwords` are for
  whoever works on this repository.
- **The help** is read from `tep`'s source, through the repository's own Vite (`cliHelp` in the hooks file): `dist-cli/tep.mjs` is a
  build, and may be older than the code. It needs the repository's `pnpm install`.

## Last run

2026-12-31, the first run: the pages were there, written from `tep help` since 2026-12-06, and got their `command`.

| Setting | Value | From |
| --- | --- | --- |
| `areas.cli.directory` | `docs/cli` | the default, where the pages were |

Which commands get a page is this skill's choice, from what the README tells a person to run: the user was not asked.
