# Setup

Reviewed: 2026-11-22

How to get Elegant Passwords running from a fresh clone, and how a version is released.

## Requirements

- Node 24 or later (`engines` in `package.json`).
- pnpm 11.5.0, the version `packageManager` names (`corepack enable pnpm` provides it).
- Linux or macOS for `tep` and for `pnpm skills:install` (WSL counts as Linux); the web app builds anywhere Node runs.
- For the browser smoke tests, Playwright's Chromium (installed once, below).

## Install

```bash
pnpm install
pnpm exec playwright install chromium-headless-shell   # first time only, for pnpm test:e2e
```

The Workspace Wayfinder kit installs from the committed tarball in `vendor/`, so the install needs no token;
`pnpm-workspace.yaml` exempts it from pnpm's release-age check.

## Configure

- `.env.development`: `VITE_OWN_HOSTS`, the hosts besides `localhost` and `127.0.0.1` where the dev server is the
  app's own origin, so My list and the current batch may be stored (`src/state/origin.ts`).
- At build time: `BASE_PATH` (the base the app is served under; default `/`) and `VITE_OWN_HOSTS`. The deploy sets
  both from the repository variable `PAGES_DOMAIN` ([README](../README.md), "Deploy").
- Ports: this repository's block is 4270-4279, bound to 127.0.0.1: 4270 the dev server, 4271 the preview, 4272 and
  4273 the smoke tests' build and dev targets, 4274 and 4275 the workspace's dev server and preview. They are set in
  `vite.config.ts`, `playwright.config.ts` and `wayfinder/src/workspace.config.mts`.
- `tep`: `TEP_BIN_DIR` links it from another directory than `~/.local/bin`.

## Run

```bash
pnpm dev                 # the web app, http://127.0.0.1:4270
pnpm tep g               # tep from the checkout, after pnpm build:cli
pnpm link:cli            # builds tep and links ~/.local/bin/tep to it
pnpm workspace:dev       # the engineering workspace, http://127.0.0.1:4274
```

The README's "Command line" section has `tep`'s commands in full.

## Test

```bash
pnpm typecheck           # tsc -b over everything but the workspace
pnpm test                # the unit tests (Vitest)
pnpm test:e2e            # the browser smoke tests, against the build on 4272 and the dev server on 4273
pnpm workspace:typecheck # the workspace app
pnpm workspace:check     # the workspace's checks: documents, reviews, registries and skills
pnpm skills:install --check   # the installed skills equal the kit's
```

Run `pnpm test:e2e` after each iteration (README, "Use").

## Build

```bash
pnpm build               # the web app into dist/
pnpm preview             # serves it, http://127.0.0.1:4271
pnpm build:cli           # tep into dist-cli/tep.mjs, one file that needs only Node 24
pnpm workspace:build     # the workspace into wayfinder/dist/; pnpm workspace:preview serves it on 4275
```

## Release

Every push to `main`, merges included, runs `.github/workflows/pages.yml`: the checks in `check.yml`, then a build
published to GitHub Pages at https://salientform.github.io/elegant-password/. There is no version tag or npm release
yet: `tep` is linked from a checkout (`pnpm link:cli`), and publishing the core as `@salientform/elegant-passwords` is
the roadmap's EP-M1.1, with the decision to publish still open (TODO EP-5).

To upgrade Workspace Wayfinder: download the new release's tarball into `vendor/`, then
`pnpm add -D file:vendor/salientform-workspace-wayfinder-<new>.tgz`, `git rm` the old tarball, `pnpm skills:install`
and `pnpm workspace:check`, and commit the tarball, `package.json`, the lockfile and the skills together.
