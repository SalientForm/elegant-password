# Wayfinder Onboard: Elegant Passwords

## Rules

### Shape

- A single-package pnpm repository (no workspaces, no monorepo tool). The workspace app is `workspace/`, an install of its
  own: its rendered `package.json`, `pnpm-workspace.yaml` and `run.mjs`, its lockfile and `vendor/` tarball. The root keeps
  the `wayfinder` pointer and the five launcher scripts. Vitest's root config excludes `workspace/**`.
- The workspace is a development tool: the product's production dependencies, its root `tsconfig.json` (which does
  not include `workspace/`) and its GitHub Pages build (`pnpm build`, the root `vite.config.ts`) do not change.
- No Tailwind: `workspace/src/styles.css` imports the kit's compiled `styles.css`.
- Repository: `https://github.com/SalientForm/elegant-password` (the remote's SSH alias `salientform-github` is
  `github.com`), branch `main`. GitHub is read as the account `.env` names (`WAYFINDER_GH_USER`); git ignores `.env`.

### Ports

4274 (dev), inside the repository's block 4270-4279 (the machine-wide port table, outside the repository). It is the
workspace's one port, registered in the block and the hub's manifest, Tailscale Serve `:4274`. The user's rules of
2026-12-15: a branch is tried by serving its worktree on the usual port (`hub start --checkout`), and one-off servers (test
targets, a build being verified) take ports above 11000, the block shifted by 10000, recorded in no config, env file or
manifest. The ports are told in `docs/SETUP.md` ("Configure" and "Run") and the README's "Use" commands. 4270 is the
product's dev server; 14272 and 14273 its Playwright targets.

### Areas

- **API is left out** (`absentAreas`): there is no HTTP API or OpenAPI document. The user's rule of 2026-12-06 is that its
  screen is left out when there is no API.
- **CLI** has no area yet. The user's rule of 2026-12-06 is that a repository with a CLI documents it in its workspace;
  the kit has no such area (WW-23 in the kit's TODO list). The tep pages are `docs/cli/`, written from `tep help`, and are
  document pages until the kit has the area. Do not build the area by hand in `workspace.tsx`: `pnpm workspace:sync` renders
  that file. Commit 5cd7ecf holds the hand-built one (`areas.cli`, a second `createPlatformDocsArea` with slug `cli`, About
  prose `docs/workspace/cli.md`) for the kit to start from.
- **Features and Platform Docs** are generated since 2026-12-06 (the user's decision of 2026-11-10 to leave them out was
  reversed). The library (`@salientform/elegant-passwords`) and the tep CLI are features without a route.
- **Hooks file:** `workspace/src/workspace.hooks.mjs` reads `PAGES` (`src/pages.ts`), `COLUMNS` (`src/components/columns.ts`)
  and their labels in the catalogue for `productRoutes` (hash links as paths: `#/scoring` is `/scoring`) and `navLabels`.
- **Header links:** none. **Theme:** the kit's. The product's own dark mode (the `dark` class set from the OS) is apart.

### Skills

Installed in `.agents/skills` (the default), with a relative symlink per skill in `.claude/skills` (the default
`skillLinks`), both committed; `.gitignore` ignores only `.claude/settings.local.json`.

### The kit

The kit is `@salientform/workspace-wayfinder` (SalientForm's own repository, `workspace-wayfinder`; proprietary), installed
from the release tarball in `workspace/vendor/`, committed, as the workspace folder's dependency (rendered by `wayfinder
sync`); there is no registry. Since 0.6.0 nothing of it is in the root's dependencies: the kit, `@tanstack/react-router` and
the root `pnpm-workspace.yaml`, which only left the kit out of pnpm's release-age check, went from the root then. To
upgrade: the kit README's "Upgrading" and its notes for the versions between, as `docs/SETUP.md` says.

### CI

`check.yml`, which `ci.yml` and `pages.yml` call, runs `pnpm workspace:install` and `pnpm workspace:check` after the
unit tests (the user's decision, 2026-11-11); the frozen installs work there because the kit is committed.

## Last run

2026-12-29: 0.8.0 installed afresh, at the user's word. The 0.7.0 workspace folder, the kit's skills and their links were
removed, and `wayfinder init` ran from the release tarball. (0.1.0 was installed on 2026-11-11, then upgraded to 0.3.0 on
2026-12-06, 0.4.0, 0.6.0 on 2026-12-15 and 0.7.0 on 2026-12-21.) The rules above were carried over, and corrected where the
release or the repository had changed.

- **Kept and brought to this release's format:** the document set, the reviews, the ten features, the four Platform Docs
  pages, and the hooks file, unchanged. **Built again:** the config, the route mirror, the About manifest.
- **New:** the feature audit; `docs/COMPLETED.md`; `origins.product` (4270), so Features' routes link into the app;
  `packages/core`'s README on the Readme Index.
- **Placeholders:** Prescriptions' Style, since the CSS is not assessed until the user asks for it (`assess-css`); the
  Features area's coverage, since no test config writes a `json-summary` report; and the four Platform Docs pages, until a
  person has read them.
- **Exclusions:** nothing to add. Vitest already leaves `workspace/**` out, there is no root linter or formatter, and no
  image is built.
- **Worktree hook:** updated in place.
