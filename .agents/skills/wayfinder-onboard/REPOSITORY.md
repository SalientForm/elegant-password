# Wayfinder Onboard: Elegant Passwords

The choices of the onboarding run on 2026-11-10, the upgrades to 0.3.0 on 2026-12-06, to 0.6.0 on 2026-12-15 and to
0.7.0 on 2026-12-21, for the next run to start from.

## Shape

- A single-package pnpm repository (no workspaces, no monorepo tool). The workspace app is `workspace/`, an install
  of its own since 0.6.0 (the kit's 0.5.0 layout): its rendered `package.json`, `pnpm-workspace.yaml` and `run.mjs`,
  its lockfile and `vendor/` tarball. The root keeps the `wayfinder` pointer and the five launcher scripts
  (`workspace:install`, `sync`, `dev`, `build`, `check`). The kit and `@tanstack/react-router` left the root's dev
  dependencies with that upgrade, and the root `pnpm-workspace.yaml`, which only excluded the kit from pnpm's
  release-age check, went with them. Vitest's root config excludes `workspace/**`.
- The workspace is a development tool: the product's production dependencies, its root `tsconfig.json` (which does
  not include `workspace/`) and its GitHub Pages build (`pnpm build`, the root `vite.config.ts`) do not change.
- No Tailwind: `workspace/src/styles.css` imports the kit's compiled `styles.css`.
- Repository: `https://github.com/SalientForm/elegant-password` (the remote's SSH alias `salientform-github` is
  `github.com`), branch `main`.

## Ports

4274 (dev), inside the repository's block 4270-4279 (the machine-wide port table, outside the repository). It is the
workspace's one port (the kit's only port since 0.6.0), registered in the block and the hub's manifest, Tailscale
Serve `:4274`. The user's rules of 2026-12-15: a branch is tried by serving its worktree on the usual port
(`hub start --checkout`), and one-off servers (test targets, a build being verified) take ports above 11000, the block
shifted by 10000, recorded in no config, env file or manifest. It registers its ports in `docs/SETUP.md` ("Configure"
and "Run") and the README's "Use" commands. 4270 is the product's dev server; 14272 and 14273 its Playwright targets.

## Areas

- **All six**, as the kit requires since 0.3.0 (upgraded 2026-12-06). Readme, Audit and About are generated.
- **Audit** reads the document set: `docs/ROADMAP.md`, `docs/TODO.md` (moved from the root `TODO.md` on 2026-12-06)
  and `docs/ARCHITECTURE.md`. The id prefix is `EP` (Elegant Passwords' initials): `EP-M1.1`, `EP-4`. Phase kinds are
  the template's; TODO areas are `app`, `core` (`src/lib`), `cli`, `docs` and `repo`; TODO sources are `idea`,
  `user`, `dossier` and `audit`, or a path. Specs are deleted once built (`docs/decisions.md`), so the roadmap's
  Completed rows carry `—` for their spec and plan. No feature audit: Audit's Features page is the kit's placeholder.
- **Features and Platform Docs** are generated since 2026-12-06 (the user's decision of 2026-11-10 to leave them out
  was reversed): the catalogue is `docs/features/`, the route mirror `workspace/src/product-routes.json`, the pages
  `docs/platform/`. The library (`@salientform/elegant-passwords`) and the tep CLI are features without a route.
- **CLI** has no area yet. The user's rule of 2026-12-06 is that a repository with a CLI documents it in its
  workspace, beside API; the kit has no such area (WW-23 in the kit's TODO list). The tep pages are `docs/cli/`,
  written from `tep help`, and are document pages until the kit has the area. Do not build the area by hand in
  `workspace.tsx`: `pnpm workspace:sync` renders that file. Commit 5cd7ecf holds the hand-built one (`areas.cli`, a
  second `createPlatformDocsArea` with slug `cli`, About prose `docs/workspace/cli.md`) for the kit to start from.
- **API** is a placeholder: there is no HTTP API or OpenAPI document. The same rule says its screen is left out when
  there is no API, which the kit cannot do yet (WW-24), so the header shows the placeholder. Monitor is gone from the
  kit.
- **Contents links** on a rendered document miss their headings on the dev server (WW-22, the kit's heading ids
  under React's StrictMode). A built workspace (`pnpm workspace:build`) is not affected.
- **Hooks file:** `workspace/src/workspace.hooks.mjs` reads `PAGES` (`src/pages.ts`) and `COLUMNS` (`src/components/columns.ts`) for
  `productRoutes` (hash links as paths: `#/scoring` is `/scoring`) and `navLabels` (the pages, then the columns).
- **Header links:** none. **Theme:** the kit's (`startTheme()` and `ThemeToggle`); the app has no theme system of its
  own.

## Skills

Installed in `.agents/skills` (the default), with a relative symlink per skill in `.claude/skills` (the default
`skillLinks`), both committed; `.gitignore` ignores only `.claude/worktrees/` and `.claude/settings.local.json`.

## The kit

The kit is `@salientform/workspace-wayfinder` (SalientForm's own repository, `workspace-wayfinder`; proprietary),
installed from the release tarball `workspace/vendor/salientform-workspace-wayfinder-0.7.0.tgz`, committed, as the
workspace folder's dependency (rendered by `wayfinder sync`); there is no registry. 0.1.0 was installed on 2026-11-11,
upgraded to 0.3.0 on 2026-12-06 (0.2.0's theme came with it), to 0.4.0, to 0.6.0 on 2026-12-15 (0.5.0's own
install and 0.6.0's one port), and to 0.7.0 on 2026-12-21 (new worktrees leave the workspace out, by a git hook that
`pnpm workspace:install` puts in place in each clone). To upgrade: the kit README's "Upgrading" (the new tarball into `workspace/vendor/`, the
old one removed, `wayfinder sync` from the new tarball, `pnpm workspace:install`), its notes for the versions between,
`node .agents/skills/assess-workspace/scripts/propose.mjs --write`, `pnpm workspace:check`.

## CI

`check.yml`, which `ci.yml` and `pages.yml` call, runs `pnpm workspace:install` and `pnpm workspace:check` after the
unit tests (the user's decision, 2026-11-11); the frozen installs work there because the kit is committed.
