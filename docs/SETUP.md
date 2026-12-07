# Setup

Reviewed: 2026-12-06

How to get Elegant Passwords running from a fresh clone, and how a version is released.

## Requirements

- **Node 24** or later (`engines` in `package.json`).
- **pnpm 11.5.0**, the version `packageManager` names; `corepack enable pnpm` provides it.
- **Linux, macOS or WSL** for `tep` (its clipboard tools and `~/.local/bin` link) and for `pnpm skills:install`, which
  writes symlinks.
- **Chromium for Playwright**, once, for the browser smoke tests: `pnpm exec playwright install chromium-headless-shell`.
- No database, server or Docker: the app runs in the browser.

## Install

```bash
git clone https://github.com/SalientForm/elegant-password.git && cd elegant-password
pnpm install
```

The Workspace Wayfinder tarball is committed under `vendor/`, so the install needs no token. For the command line
alone, `pnpm link:cli` installs, builds and links it in one step (the README's "Command line").

## Configure

- **Ports**: the project's block, 4270-4279 on `127.0.0.1`. The app's dev server and preview are set in
  `vite.config.ts` (4270, 4271), the smoke-test targets in `playwright.config.ts` (4272, 4273), and the workspace's in
  `workspace/src/workspace.config.mts` (4274, 4275).
- **`.env.development`**: `VITE_OWN_HOSTS`, the hosts besides `localhost` and `127.0.0.1` where the dev server is the
  app's own origin, so My list may be stored (`src/state/origin.ts`).
- **The deploy**: the repository variable `PAGES_DOMAIN` gives the app a domain of its own (the README's "Deploy").
- **`tep`**: `./tep.yml`, written by `tep config` (the README's "Command line").

## Run

```bash
pnpm dev                                    # http://127.0.0.1:4270
pnpm build && pnpm preview                  # http://127.0.0.1:4271
pnpm build:cli && pnpm tep g                # the command line
pnpm workspace:dev                          # the engineering workspace: http://127.0.0.1:4274
pnpm workspace:build && pnpm workspace:preview   # http://127.0.0.1:4275
```

## Test

```bash
pnpm typecheck          # tsc -b
pnpm test               # the unit tests (Vitest)
pnpm test:e2e           # the browser smoke tests, against the build on 4272 and the dev server on 4273
pnpm workspace:check    # the workspace's checks
pnpm workspace:typecheck
pnpm measure:wizard     # times every tep config question against its 750 ms target
```

## Build

```bash
pnpm build              # the web app, into dist/
pnpm build:cli          # the command line, dist-cli/tep.mjs (one file, needs only Node 24)
pnpm workspace:build    # the workspace, into workspace/dist/
```

## Release

There are no versions or tags yet. Every push to `main`, merges included, deploys the web app to GitHub Pages after
the checks pass (`.github/workflows/pages.yml`; the README's "Deploy"). `tep` is not published: a checkout installs it
with `pnpm link:cli`. Publishing the core as `@salientform/elegant-passwords` is EP-M1.1 on the roadmap.

To upgrade Workspace Wayfinder: download the new release's tarball into `vendor/`, then
`pnpm add -D file:vendor/salientform-workspace-wayfinder-<new>.tgz`, `git rm` the old one, `pnpm workspace:sync`
(the workspace app and the kit's skills as the new version ships them) and `pnpm workspace:check`, review the diff and
commit them together (the kit's README, "Upgrading"). The workspace app's files are rendered by `workspace:sync`: change
the config, not them.
