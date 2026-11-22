# Setup

Reviewed: 2026-11-22

How to get Elegant Passwords running from a fresh clone, and how a version is released.

## Requirements

- Node 24 or later (`engines` in `package.json`).
- pnpm 11.5.0, the `packageManager` in `package.json`; `corepack enable pnpm` provides it.
- Linux or macOS for `tep` and for `pnpm link:cli`; the web app runs in any modern browser.
- For the browser smoke tests, Playwright's Chromium, installed once (below).

## Install

```bash
git clone https://github.com/SalientForm/elegant-password.git && cd elegant-password
pnpm install
pnpm exec playwright install chromium-headless-shell   # first time only, for pnpm test:e2e
```

The Workspace Wayfinder kit installs from the tarball committed in `vendor/`, so the install needs no registry
token. To put `tep` on the PATH, `pnpm link:cli` (the README's "Command line" section has the details).

## Configure

- `.env.development`: `VITE_OWN_HOSTS`, the hosts besides `localhost` and `127.0.0.1` where the dev server is the
  app's own origin, so My list and the current batch may be stored.
- `BASE_PATH` (build time): the path the built app is served under; the Pages deploy sets it.
- `PAGES_DOMAIN` (a repository variable on GitHub): the app's own domain, when it has one (the README's "Deploy").
- Ports, this repository's block 4270-4279: the dev server 4270, the preview 4271, the smoke tests' targets 4272
  (the build) and 4273 (the dev server), the Engineering Workspace's dev server 4274 and its preview 4275, all on
  `127.0.0.1`.

## Run

```bash
pnpm dev               # http://127.0.0.1:4270
pnpm workspace:dev     # the Engineering Workspace, http://127.0.0.1:4274
pnpm tep g             # tep from the project, after pnpm build:cli
```

## Test

```bash
pnpm typecheck         # tsc -b
pnpm test              # unit tests (Vitest)
pnpm test:e2e          # browser smoke tests (Playwright), against the build on 4272 and the dev server on 4273
pnpm workspace:check   # the Engineering Workspace's checks
pnpm workspace:typecheck
```

`pnpm measure:modes` and `pnpm measure:wizard` rerun the measurements behind the typing modes and the wizard's timing.

## Build

```bash
pnpm build && pnpm preview                       # the web app, dist/, http://127.0.0.1:4271
pnpm build:cli                                   # tep, dist-cli/tep.mjs
pnpm workspace:build && pnpm workspace:preview   # the Engineering Workspace, wayfinder/dist/, http://127.0.0.1:4275
```

## Release

There are no versioned releases. Every push to `main` runs `.github/workflows/pages.yml`, which runs the checks and
publishes the web app to GitHub Pages (the README's "Deploy"). `tep` is not published: each user builds and links
it from a checkout with `pnpm link:cli`.
