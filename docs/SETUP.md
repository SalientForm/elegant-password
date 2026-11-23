# Setup

Reviewed: 2026-11-23

How to get Elegant Passwords running from a fresh clone, and how a version is released.

## Requirements

- Node 24 or later (`engines` in `package.json`).
- pnpm 11.5.0, the `packageManager` in `package.json` (`corepack enable pnpm` provides it).
- Chromium for the browser smoke tests, installed once by Playwright (Test, below).
- `tep`, the command line, runs on Linux and macOS. `pnpm skills:install`, which writes symbolic links, runs on Linux,
  macOS or WSL.
- No database, no Docker and no service: the web app runs entirely in the browser.

## Install

    git clone https://github.com/SalientForm/elegant-password.git && cd elegant-password
    pnpm install

The Workspace Wayfinder kit installs from the tarball committed under `vendor/`, so the install needs no registry token.
To put `tep` on the PATH instead, `pnpm link:cli` does the install, the build and the link in one command (the README's
"Command line" has the details).

## Configure

- `.env.development`: `VITE_OWN_HOSTS`, the hosts besides localhost and 127.0.0.1 where the dev server is the app's own
  origin, so My list and the current batch may be stored (`src/state/origin.ts`).
- The deploy reads `BASE_PATH` (the path the app is built under) and `VITE_OWN_HOSTS`, both set by
  `.github/workflows/pages.yml` from the repository variable `PAGES_DOMAIN` (the README's "Deploy").
- `TEP_BIN_DIR`: where `pnpm link:cli` links `tep` from, instead of `~/.local/bin`.
- Ports: this project's block is 4270-4279, every server bound to 127.0.0.1: 4270 the dev server, 4271 the preview,
  4272 and 4273 the browser smoke tests' servers, 4274 the workspace's dev server and 4275 its preview.

## Run

    pnpm dev                 # the web app, http://127.0.0.1:4270
    pnpm build:cli           # the command line, dist-cli/tep.mjs
    pnpm tep g               # run it from the checkout
    pnpm workspace:dev       # the Engineering Workspace, http://127.0.0.1:4274

## Test

    pnpm typecheck           # tsc -b
    pnpm test                # the unit tests (Vitest)
    pnpm test:e2e            # the browser smoke tests (Playwright), against the build on 4272 and the dev server on 4273
    pnpm workspace:check     # the workspace's checks: its registries and the documents in docs/
    pnpm workspace:typecheck # the workspace app's types

Before the first `pnpm test:e2e`: `pnpm exec playwright install chromium-headless-shell`. CI (`check.yml`) runs
`pnpm install --frozen-lockfile`, `pnpm typecheck`, `pnpm test`, `pnpm workspace:check`, `pnpm build:cli`, the
Playwright install and `pnpm test:e2e`.

## Build

    pnpm build && pnpm preview                    # the web app into dist/, served on http://127.0.0.1:4271
    pnpm build:cli                                # dist-cli/tep.mjs, one file that needs only Node 24
    pnpm workspace:build && pnpm workspace:preview # the workspace into wayfinder/dist/, served on http://127.0.0.1:4275

## Release

There are no versions or tags yet. Every push to `main` deploys the web app to GitHub Pages
(`.github/workflows/pages.yml`, the README's "Deploy"), after the same checks CI runs. `tep` is not published:
`pnpm link:cli` links a checkout's build. Publishing the core as a package is the roadmap's EP-M1.1.
