# Architecture

Reviewed: 2026-11-22

## Overview

Elegant Passwords generates passwords that are hard to guess, easy to remember and fast to type: enter a site's rules
and it suggests passwords that read as a sentence, each with an explanation and its strength figures. It has two front
ends over one shared core: a web app that runs entirely in the browser (nothing is sent anywhere), for anyone choosing a
password, and `tep`, a command line that makes and scores the same passwords in a terminal. The design decisions behind
both are in [decisions.md](decisions.md), and the algorithm step by step in [algorithm-flow.md](algorithm-flow.md).

## Repository layout

| Path | What it holds |
| --- | --- |
| `src/lib/` | the shared core: every algorithm, rule, preset, label and reading, in plain TypeScript with no browser, Node or React; `src/lib/config/` is the configuration model both front ends read |
| `src/state/` | the web app's provider, persistence and origin rules |
| `src/components/` | the web app's React UI |
| `src/prompts/` | the Fun page's two rebuild prompts |
| `src/cli/` | `tep`, the command line (imports only the core, Node, `yaml`, `zod` and `@clack/prompts`) |
| `build/` | the Content-Security-Policy added at build time (`build/csp.ts`) |
| `e2e/` | the Playwright browser smoke tests |
| `scripts/` | the repository's Node scripts: linking `tep`, the common-password list, test titles, measurements |
| `docs/` | the document set, the design decisions, the algorithm flow, the specs and plans, and the workspace's reviews |
| `wayfinder/` | the engineering workspace (Workspace Wayfinder), a Vite app of its own over the repository's files |
| `.agents/skills/` | the Workspace Wayfinder skills, installed by `pnpm skills:install` and linked from `.claude/skills/` |
| `vendor/` | the Workspace Wayfinder release tarball the workspace installs from |
| `.github/workflows/` | CI (`ci.yml`), the checks it and the deploy share (`check.yml`) and the GitHub Pages deploy (`pages.yml`) |

## Stack summary

The concrete stack, one line per concern. `planned` marks a decided replacement or addition that is not built yet;
its Ref names the roadmap phase that delivers it.

### Runtime and tooling

| Item | Status | Note | Ref |
| --- | --- | --- | --- |
| Node 24 | current | `engines` in package.json | package.json |
| pnpm 11 | current | `packageManager` | pnpm-workspace.yaml |
| TypeScript 7 | current | `tsc -b` typechecks the app, the CLI, the tests and the configs | tsconfig.json |

### Web app

| Item | Status | Note | Ref |
| --- | --- | --- | --- |
| React 19 | current | | src/main.tsx |
| Vite 8 | current | dev server, build and preview; the CSP plugin | vite.config.ts |
| marked 18 | current | the Fun page's markdown | src/components/FunPage.tsx |
| zxcvbn 4.4.2 | current | the fourth badge, loaded on first use | src/state/zxcvbnCheck.ts |

### Core and command line

| Item | Status | Note | Ref |
| --- | --- | --- | --- |
| zod 4 | current | the configuration's schema | src/lib/config/check.ts |
| yaml 2 | current | the configuration as YAML text | src/lib/config/yaml.ts |
| @clack/prompts 1 | current | `tep config`'s questions | src/cli/prompter.ts |
| tsdown 0.23 | current | bundles `tep` into one file, `dist-cli/tep.mjs` | tsdown.config.ts |
| `@salientform/elegant-passwords` | planned | the core as an npm package | EP-M1.1 |

### Testing

| Item | Status | Note | Ref |
| --- | --- | --- | --- |
| Vitest 5 | current | unit tests beside their files, jsdom for the UI | vite.config.ts |
| Testing Library | current | React component tests | src/App.test.tsx |
| Playwright 1 | current | browser smoke tests against the build and the dev server | playwright.config.ts |

### Engineering workspace

| Item | Status | Note | Ref |
| --- | --- | --- | --- |
| Workspace Wayfinder 0.3.0 | current | the workspace app and its checks, from the vendored tarball | wayfinder/vite.config.ts |
| TanStack Router and Query | current | the workspace's router and Monitor's requests (the product uses neither) | wayfinder/src/router.tsx |

## Running it

The commands that start, test and build Elegant Passwords, one line each; the steps in full are in
[SETUP.md](SETUP.md). Every port is in this repository's block, 4270-4279, bound to 127.0.0.1.

| Command | What it does | Port |
| --- | --- | --- |
| `pnpm dev` | the web app's dev server | 4270 |
| `pnpm build && pnpm preview` | builds the web app into `dist/` and serves it | 4271 |
| `pnpm test` | the unit tests (Vitest) | |
| `pnpm typecheck` | typechecks everything but the workspace | |
| `pnpm test:e2e` | the browser smoke tests, against the build and the dev server it starts | 4272, 4273 |
| `pnpm build:cli` | builds `tep` into `dist-cli/tep.mjs`; `pnpm tep g` runs it | |
| `pnpm link:cli` | builds `tep` and links it into `~/.local/bin` | |
| `pnpm workspace:dev` | the engineering workspace's dev server | 4274 |
| `pnpm workspace:build && pnpm workspace:preview` | builds the workspace into `wayfinder/dist/` and serves it | 4275 |
| `pnpm workspace:check` | the workspace's checks: documents, reviews, registries and skills | |

## Deployment

Every push to `main` runs `.github/workflows/pages.yml`: the checks in `check.yml` (the same workflow `ci.yml` runs on
every branch push and pull request), then a build under `/elegant-password/` (`BASE_PATH`), published to GitHub Pages
at https://salientform.github.io/elegant-password/. With the repository variable `PAGES_DOMAIN` set, the app builds at
`/` for a domain of its own. `tep` is not published: `pnpm link:cli` links a checkout's build. The engineering
workspace is not deployed; it runs locally.

## Planned migrations

Deliberate, decided changes to the architecture above, each an open roadmap phase. Goal, scope and sequencing for
each live in the roadmap.

- **EP-M1.1 The core as an npm package** — [ROADMAP.md](ROADMAP.md#ep-m11-the-core-as-an-npm-package)
