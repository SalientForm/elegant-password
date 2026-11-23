# Architecture

Reviewed: 2026-11-23

## Overview

Elegant Passwords generates passwords that read as a sentence, sit comfortably under the fingers and are still hard
to guess, and explains each one. It is one TypeScript core (`src/lib/`) with two front ends: a React web app that runs
entirely in the browser, published to GitHub Pages, and `tep`, a command line for Node 24. People use the web app when
signing up to a site; the command line serves scripts and terminals. The design decisions behind it are in
[decisions.md](decisions.md), and how every rule is enforced in [algorithm-flow.md](algorithm-flow.md).

## Repository layout

| Path | What it holds |
| --- | --- |
| `src/lib/` | the shared core: word pools, the keyboard model, generation, scoring, validation and the config model (`src/lib/config/`), plain TypeScript with no browser, Node or React |
| `src/components/`, `src/state/`, `src/App.tsx`, `src/main.tsx` | the web app: React components, and the provider and stores that own state and persistence |
| `src/cli/` | `tep`, the command line: flags, config files, the wizard, output and the clipboard |
| `src/prompts/` | the Fun page's two prompts, for the app and for the command line |
| `build/` | `csp.ts`, the Content-Security-Policy added to the built page |
| `e2e/` | the Playwright smoke tests, against the build and the dev server |
| `scripts/` | development scripts: linking `tep`, measurements, the test-title list, the common-password list |
| `docs/` | the document set, the design decisions, the algorithm flow, specs and plans, and the reviews (`docs/reviews/`) |
| `wayfinder/` | the engineering workspace (Workspace Wayfinder), a development tool outside the app's build |
| `.agents/skills/`, `.claude/skills/` | the workspace's skills, and Claude Code's links to them |
| `.github/workflows/` | the checks (`check.yml`), called by CI (`ci.yml`) and the Pages deploy (`pages.yml`) |
| `vendor/` | the Workspace Wayfinder release tarball the workspace installs from |

## Stack summary

The concrete stack, one line per concern. `planned` marks a decided replacement or addition that is not built yet;
its Ref names the roadmap phase that delivers it.

### Language and runtime

| Item | Status | Note | Ref |
| --- | --- | --- | --- |
| TypeScript 7 | current | `tsc -b` typechecks everything | tsconfig.json |
| Node 24 | current | `engines`; `tep` targets it | package.json |
| pnpm 11 | current | `packageManager` | package.json |

### Web app

| Item | Status | Note | Ref |
| --- | --- | --- | --- |
| React 19 | current | | src/main.tsx |
| Vite 8 | current | dev server, build, the CSP plugin | vite.config.ts |
| marked 18 | current | the Fun page's markdown | src/components/FunPage.tsx |

### Core

| Item | Status | Note | Ref |
| --- | --- | --- | --- |
| zxcvbn 4.4.2 | current | the fourth badge, loaded on first use | src/lib/zxcvbnReading.ts |
| zod 4 | current | the config schema | src/lib/config/model.ts |
| yaml 2 | current | config files as YAML | src/lib/config/yaml.ts |
| `@salientform/elegant-passwords` | planned | the core as an npm package | EP-M1.1 |

### Command line

| Item | Status | Note | Ref |
| --- | --- | --- | --- |
| tsdown 0.23 | current | bundles `dist-cli/tep.mjs` with its dependencies inlined | tsdown.config.ts |
| @clack/prompts 1 | current | the `tep config` wizard | src/cli/prompter.ts |

### Tests

| Item | Status | Note | Ref |
| --- | --- | --- | --- |
| Vitest 5 | current | unit tests, jsdom for components | vite.config.ts |
| Testing Library | current | React components | |
| Playwright 1 | current | smoke tests against the build and the dev server | playwright.config.ts |

### Workspace

| Item | Status | Note | Ref |
| --- | --- | --- | --- |
| Workspace Wayfinder 0.3 | current | the engineering workspace, from a vendored tarball | wayfinder/vite.config.ts |
| TanStack Router 1, TanStack Query 5 | current | the workspace app's router and Monitor's requests | wayfinder/src/router.tsx |

### Hosting and CI

| Item | Status | Note | Ref |
| --- | --- | --- | --- |
| GitHub Actions | current | the checks and the deploy | .github/workflows/check.yml |
| GitHub Pages | current | the built app | .github/workflows/pages.yml |

## Running it

The commands that start, test and build Elegant Passwords, one line each; the steps in full are in [SETUP.md](SETUP.md).

| Command | What it does | Port |
| --- | --- | --- |
| `pnpm dev` | the web app's dev server | 4270 |
| `pnpm build && pnpm preview` | builds the app into `dist/` and serves it | 4271 |
| `pnpm test` | the unit tests (Vitest) | |
| `pnpm typecheck` | typechecks the whole repository | |
| `pnpm test:e2e` | the smoke tests against the build and the dev server | 4272, 4273 |
| `pnpm build:cli` | builds `tep` into `dist-cli/tep.mjs`; `pnpm tep` runs it | |
| `pnpm link:cli` | builds `tep` and links it into `~/.local/bin` | |
| `pnpm workspace:dev` | the engineering workspace's dev server | 4274 |
| `pnpm workspace:build && pnpm workspace:preview` | builds the workspace and serves it | 4275 |
| `pnpm workspace:check` | the workspace's checks | |

## Deployment

Every push to `main` runs `.github/workflows/pages.yml`: the checks in `check.yml`, then a build under
`/elegant-password/` (`BASE_PATH`), published to GitHub Pages at https://salientform.github.io/elegant-password/. With
the repository variable `PAGES_DOMAIN` set, the build is at `/` on that domain instead. `tep` is not published: `pnpm
link:cli` links a checkout's build. The workspace is not deployed.

## Planned migrations

Deliberate, decided changes to the architecture above, each an open roadmap phase. Goal, scope and sequencing for
each live in the roadmap.

- **EP-M1.1 The core as a package** — [ROADMAP.md](ROADMAP.md#ep-m11-the-core-as-a-package-salientformelegant-passwords)
