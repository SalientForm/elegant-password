# Architecture

Reviewed: 2026-11-22

## Overview

Elegant Passwords generates passwords that are hard to guess, easy to remember and fast to type: it reads a site's
rules and suggests passwords that read as a sentence, each with an explanation and its scores. People use it in two
front ends over one shared core: a web app that runs entirely in the browser, published on GitHub Pages, and `tep`, a
command line for Linux and macOS. The design decisions behind both, with why, are in
[decisions.md](decisions.md); the algorithm, step by step, is in [algorithm-flow.md](algorithm-flow.md).

## Repository layout

| Path | What it holds |
| --- | --- |
| `src/lib/` | the shared core: every algorithm, rule, preset, label and reading, in plain TypeScript with no browser, Node or React; `src/lib/config/` holds the configuration model both front ends read |
| `src/state/`, `src/components/`, `src/App.tsx`, `src/main.tsx` | the web app: the provider that owns state, persistence and generation, and the React UI |
| `src/cli/` | `tep`, the command line: flags, config files, the wizard and output |
| `src/prompts/` | the Fun page's two rebuild prompts |
| `build/` | `csp.ts`, the Content-Security-Policy the production build adds |
| `e2e/` | the Playwright browser smoke tests |
| `scripts/` | the scripts behind `pnpm link:cli`, `pnpm stats`, `pnpm test:titles` and `pnpm common:passwords` |
| `docs/` | the document set, the design decisions, the algorithm flow, the specs and plans, the feature catalogue (`docs/features/`), the plain-language pages (`docs/platform/`) and the workspace's reviews (`docs/reviews/`) |
| `wayfinder/` | the Engineering Workspace: the Workspace Wayfinder app, its config and its hooks |
| `vendor/` | the Workspace Wayfinder tarball the workspace installs from |
| `.agents/skills/`, `.claude/skills/` | the agent skills (Workspace Wayfinder's), and Claude Code's links to them |
| `.github/workflows/` | `check.yml`, the checks, called by `ci.yml` and by `pages.yml`, the deploy |

## Stack summary

The concrete stack, one line per concern. `planned` marks a decided replacement or addition that is not built yet;
its Ref names the roadmap phase that delivers it.

### Language and tooling

| Item | Status | Note | Ref |
| --- | --- | --- | --- |
| TypeScript 7 | current | | tsconfig.json |
| Node 24 | current | `engines` in package.json | package.json |
| pnpm 11 | current | | pnpm-workspace.yaml |

### Web app

| Item | Status | Note | Ref |
| --- | --- | --- | --- |
| React 19 | current | | src/main.tsx |
| Vite 8 | current | | vite.config.ts |
| marked 18 | current | the Fun page's prompts | src/components/FunPage.tsx |
| zxcvbn 4.4.2 | current | the fourth badge, loaded on first use | src/state/zxcvbnCheck.ts |

### Command line

| Item | Status | Note | Ref |
| --- | --- | --- | --- |
| tsdown 0.23 | current | bundles `dist-cli/tep.mjs` | tsdown.config.ts |
| zod 4 | current | | src/lib/config/check.ts |
| yaml 2 | current | | src/lib/config/yaml.ts |
| @clack/prompts 1 | current | the `tep config` wizard | src/cli/prompter.ts |

### Core package

| Item | Status | Note | Ref |
| --- | --- | --- | --- |
| `@salientform/elegant-passwords`, built by tsdown from `src/lib/index.ts` | planned | | EP-M1.1 |

### Tests

| Item | Status | Note | Ref |
| --- | --- | --- | --- |
| Vitest 5 | current | with jsdom 30 and Testing Library | vite.config.ts |
| Playwright 1.64 | current | | playwright.config.ts |

### Engineering workspace

| Item | Status | Note | Ref |
| --- | --- | --- | --- |
| Workspace Wayfinder 0.2.0 | current | from `vendor/` | wayfinder/vite.config.ts |
| TanStack Router 1, TanStack Query 5 | current | the workspace only | wayfinder/src/router.tsx |

### Build and deploy

| Item | Status | Note | Ref |
| --- | --- | --- | --- |
| GitHub Actions | current | | .github/workflows/check.yml |
| GitHub Pages | current | | .github/workflows/pages.yml |

## Running it

The commands that start, test and build Elegant Passwords, one line each; the steps in full are in [SETUP.md](SETUP.md).

| Command | What it does | Port |
| --- | --- | --- |
| `pnpm dev` | the web app's dev server | 4270 |
| `pnpm build && pnpm preview` | builds the web app and serves the build | 4271 |
| `pnpm test` | the unit tests (Vitest) | — |
| `pnpm test:e2e` | the browser smoke tests (Playwright), against the build and the dev server | 4272, 4273 |
| `pnpm typecheck` | the types | — |
| `pnpm build:cli` | builds `tep` to `dist-cli/tep.mjs`; `pnpm tep g` runs it | — |
| `pnpm link:cli` | builds `tep` and links it into `~/.local/bin` | — |
| `pnpm workspace:dev` | the Engineering Workspace's dev server | 4274 |
| `pnpm workspace:build && pnpm workspace:preview` | builds the workspace and serves the build | 4275 |
| `pnpm workspace:check` | the workspace's checks: its registries, reviews and documents | — |

## Deployment

Every push to `main` runs `.github/workflows/pages.yml`: the checks in `check.yml` first, then a build under
`/elegant-password/` (`BASE_PATH`), published to GitHub Pages at https://salientform.github.io/elegant-password/. With
the repository variable `PAGES_DOMAIN` set, the build is at `/` on that domain instead. `tep` is not published: a
checkout's `pnpm link:cli` links its build. The Engineering Workspace is not deployed; it runs from a checkout.

## Planned migrations

Deliberate, decided changes to the architecture above, each an open roadmap phase. Goal, scope and sequencing for
each live in the roadmap.

- **EP-M1.1 The core package, `@salientform/elegant-passwords`** — [ROADMAP.md](ROADMAP.md#ep-m11-the-core-package-salientformelegant-passwords)
