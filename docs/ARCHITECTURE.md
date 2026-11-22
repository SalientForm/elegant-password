# Architecture

Reviewed: 2026-11-22

## Overview

Elegant Passwords generates passwords that are hard to guess, easy to remember and fast to type: from a site's rules
it suggests passwords that read as a sentence, each with an explanation and its scores. It has two front ends over one
shared core: a web app that runs entirely in the browser, for anyone making a password for a site, and `tep`, a
command line that makes and scores the same passwords in a terminal. The design decisions behind it, with why, are in
[decisions.md](decisions.md); the algorithm, step by step, in [algorithm-flow.md](algorithm-flow.md).

## Repository layout

| Path | What it holds |
| --- | --- |
| `src/lib/` | the shared core: every algorithm, rule, preset, label and reading, plain TypeScript with no browser, Node or React |
| `src/components/`, `src/state/`, `src/App.tsx`, `src/main.tsx` | the web app: React UI, and the provider that owns state, persistence and generation |
| `src/prompts/` | the Fun page's two prompts, the app's and the command line's |
| `src/cli/` | `tep`, the command line (imports only the core, Node, `yaml`, `zod` and `@clack/prompts`) |
| `build/` | the Content-Security-Policy added at build time (`csp.ts`) |
| `e2e/` | the browser smoke tests (Playwright) |
| `scripts/` | `pnpm link:cli`, the test-title, stats and common-password scripts |
| `docs/` | the document set, the design decisions, the algorithm flow, specs, plans and the workspace's reviews |
| `wayfinder/` | the Engineering Workspace, a Workspace Wayfinder app over this repository's documents and code |
| `.agents/skills/` | the Workspace Wayfinder skills, linked from `.claude/skills/` |
| `vendor/` | the Workspace Wayfinder release tarball the workspace installs from |
| `.github/workflows/` | CI: the checks (`check.yml`), called on branches (`ci.yml`) and before the Pages deploy (`pages.yml`) |

## Stack summary

The concrete stack, one line per concern. `planned` marks a decided replacement or addition that is not built yet;
its Ref names the roadmap phase that delivers it.

### Language and runtime

| Item | Status | Note | Ref |
| --- | --- | --- | --- |
| TypeScript 7 | current | | tsconfig.json |
| Node 24 | current | `engines` in package.json | package.json |
| pnpm 11 | current | `packageManager` in package.json | package.json |

### Web app

| Item | Status | Note | Ref |
| --- | --- | --- | --- |
| React 19 | current | | src/main.tsx |
| Vite 8 | current | | vite.config.ts |
| marked 18 | current | the Fun page's markdown | src/components/FunPage.tsx |
| zxcvbn 4.4.2 | current | the fourth badge, loaded on first use | package.json |
| Content-Security-Policy meta tag | current | no network at all | build/csp.ts |

### Command line

| Item | Status | Note | Ref |
| --- | --- | --- | --- |
| tsdown 0.23 | current | bundles `dist-cli/tep.mjs` | tsdown.config.ts |
| yaml 2, zod 4, @clack/prompts 1 | current | inlined into the bundle | src/cli/ |

### Core

| Item | Status | Note | Ref |
| --- | --- | --- | --- |
| `src/lib` as the package `@salientform/elegant-passwords` | planned | | EP-M1.1 |

### Tests

| Item | Status | Note | Ref |
| --- | --- | --- | --- |
| Vitest 5 | current | unit tests, jsdom for the UI | vite.config.ts |
| Playwright 1 | current | browser smoke tests | playwright.config.ts |

### Engineering workspace

| Item | Status | Note | Ref |
| --- | --- | --- | --- |
| Workspace Wayfinder 0.3.0 | current | from the tarball in `vendor/` | wayfinder/src/workspace.config.mts |
| TanStack Router 1, TanStack Query 5 | current | the workspace app only | wayfinder/src/router.tsx |

## Running it

The commands that start, test and build Elegant Passwords, one line each; the steps in full are in [SETUP.md](SETUP.md).
The ports are this repository's block, 4270-4279.

| Command | What it does | Port |
| --- | --- | --- |
| `pnpm dev` | the web app's dev server | 4270 |
| `pnpm build && pnpm preview` | builds the web app into `dist/` and serves it | 4271 |
| `pnpm test` | the unit tests (Vitest) | |
| `pnpm test:e2e` | the browser smoke tests against the build and the dev server | 4272, 4273 |
| `pnpm typecheck` | `tsc -b` over the app, the CLI, the tests and the configs | |
| `pnpm build:cli` | builds `tep` into `dist-cli/tep.mjs`; `pnpm tep g` runs it | |
| `pnpm link:cli` | builds `tep` and links `~/.local/bin/tep` to it | |
| `pnpm workspace:dev` | the Engineering Workspace's dev server | 4274 |
| `pnpm workspace:build && pnpm workspace:preview` | builds the workspace into `wayfinder/dist/` and serves it | 4275 |
| `pnpm workspace:check` | the workspace's checks: its registries and documents against the code | |

## Deployment

Every push to `main` runs `.github/workflows/pages.yml`: the checks in `check.yml`, then a build under
`/elegant-password/` (`BASE_PATH`), published to GitHub Pages at https://salientform.github.io/elegant-password/. With
the repository variable `PAGES_DOMAIN` set, it builds at `/` for that domain instead and writes `dist/CNAME`. `tep` is
not published: `pnpm link:cli` links a checkout's build. The Engineering Workspace is not deployed; it runs locally.

## Planned migrations

Deliberate, decided changes to the architecture above, each an open roadmap phase. Goal, scope and sequencing for
each live in the roadmap.

- **EP-M1.1 The core as a package: `@salientform/elegant-passwords`** — [ROADMAP.md](ROADMAP.md#ep-m11-the-core-as-a-package-salientformelegant-passwords)
