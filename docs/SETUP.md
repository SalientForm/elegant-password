# Setup

Reviewed: 2026-11-23

How to get Elegant Passwords running from a fresh clone, and how a version is released.

## Requirements

- Node 24 or later (`engines` in `package.json`).
- pnpm 11.5 (`packageManager`; `corepack enable pnpm` provides it).
- Linux, macOS or WSL for `tep` and for `pnpm skills:install`, which makes symlinks.
- For the browser smoke tests, Chromium for Playwright, installed once:
  `pnpm exec playwright install chromium-headless-shell`.

## Install

```bash
git clone https://github.com/SalientForm/elegant-password.git && cd elegant-password
pnpm install
```

The engineering workspace's kit, `@salientform/workspace-wayfinder`, installs from the tarball committed in `vendor/`,
so no registry or token is needed; `pnpm-workspace.yaml` excludes it from pnpm's release-age policy. For `tep` on the
PATH, `pnpm link:cli` (the README's "Command line").

## Configure

- `.env.development`: `VITE_OWN_HOSTS`, the hosts besides `localhost` and `127.0.0.1` where the dev server is the
  app's own origin, so My list and the current batch may be stored.
- `BASE_PATH` and `VITE_OWN_HOSTS` at build time: set by the deploy workflow from the repository variable
  `PAGES_DOMAIN`.
- Ports: this repository's block is 4270-4279, bound to 127.0.0.1: 4270 the dev server, 4271 the preview, 4272 and
  4273 the smoke tests' build and dev server, 4274 and 4275 the workspace's dev server and preview. The app's are set
  in `vite.config.ts` and `playwright.config.ts`, the workspace's in `wayfinder/src/workspace.config.mts`.

## Run

```bash
pnpm dev                # http://127.0.0.1:4270
pnpm workspace:dev      # the engineering workspace, http://127.0.0.1:4274
pnpm tep g              # tep from the checkout, after pnpm build:cli
```

## Test

```bash
pnpm typecheck
pnpm test               # unit tests (Vitest)
pnpm test:e2e           # browser smoke tests (Playwright), on 4272 and 4273
pnpm workspace:check    # the workspace's checks: documents, reviews, registries
pnpm workspace:typecheck
```

`pnpm test:e2e` builds and starts its own servers; run it after each iteration (the README's "Use").

## Build

```bash
pnpm build && pnpm preview                    # http://127.0.0.1:4271
pnpm build:cli                                # dist-cli/tep.mjs
pnpm workspace:build && pnpm workspace:preview   # http://127.0.0.1:4275
```

## Release

There are no versions or tags: every push to `main` deploys. `.github/workflows/pages.yml` runs the checks, builds
under `/elegant-password/` and publishes to GitHub Pages (the README's "Deploy"). `tep` is not published.
