# Setup

Reviewed: 2026-11-23

How to get Elegant Passwords running from a fresh clone, and how a version is released.

## Requirements

- Node 24 or later (`engines` in `package.json`).
- pnpm 11.5.0 (`packageManager`; Corepack or `pnpm/action-setup` picks it up).
- For the smoke tests, Playwright's Chromium, installed once (below).
- Linux, macOS or WSL to run `pnpm skills:install`, which writes symlinks.

## Install

```bash
pnpm install
pnpm exec playwright install chromium-headless-shell   # first time only, for pnpm test:e2e
```

The engineering workspace's kit installs from `vendor/salientform-workspace-wayfinder-0.3.0.tgz`, committed with the
lockfile, so no registry token is needed.

## Configure

- `.env.development`: `VITE_OWN_HOSTS`, the hosts besides `localhost` and `127.0.0.1` where the dev server is the
  app's own origin, so My list and the current batch may be stored.
- At build time: `BASE_PATH`, the path the app is served under (default `/`), and `VITE_OWN_HOSTS`; the Pages deploy
  sets both (README, "Deploy").
- Ports, this project's block 4270-4279: 4270 the dev server, 4271 the preview, 4272 and 4273 the smoke tests' build
  and dev server, 4274 the workspace's dev server, 4275 its preview. All bind `127.0.0.1`.

## Run

- `pnpm dev`: the web app on http://127.0.0.1:4270.
- `pnpm build:cli`, then `pnpm tep g`: the command line; `pnpm link:cli` links it as `tep` (README, "Command line").
- `pnpm workspace:dev`: the engineering workspace on http://127.0.0.1:4274.

## Test

- `pnpm typecheck` and `pnpm test`: types and the unit tests.
- `pnpm test:e2e`: builds the app and runs the smoke tests against the build (4272) and the dev server (4273).
- `pnpm workspace:check`: the workspace's checks (every markdown file reviewed, the registries and skills current).
- CI runs all of these through `.github/workflows/check.yml`.

## Build

- `pnpm build`: the web app into `dist/`; `pnpm preview` serves it on 4271.
- `pnpm build:cli`: `tep` into `dist-cli/tep.mjs`.
- `pnpm workspace:build`: the workspace into `wayfinder/dist/`; `pnpm workspace:preview` serves it on 4275.

## Release

The web app has no versioned release: every push to `main` deploys it to GitHub Pages (`.github/workflows/pages.yml`,
README "Deploy"). `tep` is not published; the core's npm package is planned (EP-M1.1 in [ROADMAP.md](ROADMAP.md)).
