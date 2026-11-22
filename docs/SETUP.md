# Setup

Reviewed: 2026-11-22

How to get Elegant Passwords running from a fresh clone, and how a version is released. The README's "Use", "Command
line" and "Deploy" sections ([README.md](../README.md)) give each step in full.

## Requirements

- Node 24 or later (`engines` in `package.json`).
- pnpm 11.5.0 (`packageManager`; Corepack or `pnpm/action-setup` picks it up).
- Linux, macOS or WSL to install the workspace's skills (`pnpm skills:install` writes symlinks).
- For the browser smoke tests, Playwright's Chromium.

## Install

```bash
pnpm install
pnpm exec playwright install chromium-headless-shell   # first time only, for pnpm test:e2e
```

The Workspace Wayfinder kit installs from its committed tarball, `vendor/salientform-workspace-wayfinder-0.3.0.tgz`,
so no registry or token is needed; `pnpm-workspace.yaml` excludes it from pnpm's release-age policy.

## Configure

- `.env.development`: `VITE_OWN_HOSTS`, the hosts where the dev server counts as the app's own origin, so My list and
  the current batch may be stored (`src/state/origin.ts`). `127.0.0.1` and `localhost` always count.
- The deploy reads `BASE_PATH` (the base the app is built under) and `VITE_OWN_HOSTS`, both set by
  `.github/workflows/pages.yml` from the repository variable `PAGES_DOMAIN` (README, "Deploy").
- Ports: this project's block is 4270-4279, all on `127.0.0.1`: 4270 the dev server, 4271 the preview, 4272 and 4273
  the smoke tests' build and dev server, 4274 and 4275 the workspace's dev server and preview.

## Run

```bash
pnpm dev                 # http://127.0.0.1:4270
pnpm build:cli           # the command line, dist-cli/tep.mjs; pnpm tep g runs it
pnpm link:cli            # puts the built tep on the PATH; pnpm unlink:cli removes it
pnpm workspace:dev       # the engineering workspace, http://127.0.0.1:4274
```

## Test

```bash
pnpm typecheck           # tsc -b
pnpm test                # unit tests (Vitest)
pnpm test:e2e            # browser smoke tests against the build on 4272 and the dev server on 4273
pnpm workspace:check     # the workspace's checks: documents, reviews and registries
pnpm workspace:typecheck # the workspace app's types
```

`pnpm measure:modes` and `pnpm measure:wizard` time the mode profiles and the wizard's questions; `pnpm stats`
rewrites the development statistics.

## Build

```bash
pnpm build && pnpm preview          # the web app, http://127.0.0.1:4271
pnpm build:cli                      # tep
pnpm workspace:build && pnpm workspace:preview   # the workspace, http://127.0.0.1:4275
```

## Release

There are no versioned releases. Every push to `main` runs the checks (`check.yml`) and deploys the web app to GitHub
Pages (`pages.yml`), at https://salientform.github.io/elegant-password/. `tep` is not published: a checkout's build is
linked with `pnpm link:cli`. Publishing the core as `@salientform/elegant-passwords` is the roadmap's EP-M1.1, and
whether and when to publish is still open ([ROADMAP.md](ROADMAP.md)).
