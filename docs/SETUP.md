# Setup

Reviewed: 2026-11-22

How to get Elegant Passwords running from a fresh clone, and how a version is released.

## Requirements

- Node 24 or later (`engines` in `package.json`).
- pnpm 11.5.0, the version `packageManager` names (`corepack enable pnpm` provides it).
- Linux or macOS for `tep`; Linux, macOS or WSL for `pnpm skills:install`, which makes symlinks.
- For the browser smoke tests, Chromium from Playwright: `pnpm exec playwright install chromium-headless-shell`, once.

## Install

```bash
git clone https://github.com/SalientForm/elegant-password.git && cd elegant-password
pnpm install
```

Workspace Wayfinder installs from the tarball committed under `vendor/`, so the install needs no registry token.

## Configure

- `.env.development`: `VITE_OWN_HOSTS`, the hosts besides `localhost` and `127.0.0.1` where the dev server is the app's
  own origin, so My list and the current batch may be stored there (the README's "Deploy").
- The deploy reads the repository variable `PAGES_DOMAIN` and sets `BASE_PATH` and `VITE_OWN_HOSTS` from it.
- Ports, all in this repository's block, 4270-4279, bound to 127.0.0.1: 4270 the dev server, 4271 the preview, 4272
  and 4273 the smoke tests' build and dev server, 4274 and 4275 the Engineering Workspace's dev server and preview.

## Run

- `pnpm dev`: the web app at http://127.0.0.1:4270.
- `pnpm link:cli`: builds `tep` and links it into `~/.local/bin` (the README's "Command line"); without the link,
  `pnpm build:cli` and then `pnpm tep g`.
- `pnpm workspace:dev`: the Engineering Workspace at http://127.0.0.1:4274.

## Test

- `pnpm typecheck` and `pnpm test`: the types and the unit tests.
- `pnpm test:e2e`: builds the app and runs the browser smoke tests against the build (4272) and the dev server (4273).
- `pnpm workspace:check`: the Engineering Workspace's checks; `pnpm workspace:typecheck` its types.
- `pnpm measure:modes` and `pnpm measure:wizard` rerun the measurements behind the typing modes and the wizard's
  timing.

## Build

- `pnpm build`: the web app into `dist/` (`pnpm preview` serves it at http://127.0.0.1:4271).
- `pnpm build:cli`: `tep` into `dist-cli/tep.mjs`.
- `pnpm workspace:build`: the Engineering Workspace into `wayfinder/dist/` (`pnpm workspace:preview` serves it at
  http://127.0.0.1:4275).

## Release

There are no versioned releases: every push to `main` deploys the web app to GitHub Pages after the checks pass
(`.github/workflows/pages.yml`; the README's "Deploy"). `tep` is not published. The core package's versions and
publishing are planned under EP-M1.1 in the [roadmap](ROADMAP.md).
