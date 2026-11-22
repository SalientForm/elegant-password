# Architecture

Reviewed: 2026-11-22

## Overview

Elegant Passwords generates passwords that are hard to guess, easy to remember and fast to type: given a site's
rules, it suggests passwords that read as a sentence, each with an explanation and its strength figures. It has two
front ends over one core: a web app that runs entirely in the browser (nothing is sent anywhere), used by anyone
making a password, and `tep`, a command line for the same engine. The core, `src/lib/`, holds every algorithm, rule,
preset, label and reading once, in plain TypeScript with no browser, Node or React; it is becoming the npm package
`@salientform/elegant-passwords` (EP-M1.1), which Dossier will use for its password dialog. The design decisions,
with why, are in [decisions.md](decisions.md), and the algorithm's flow in [algorithm-flow.md](algorithm-flow.md).

## Repository layout

| Path | What it holds |
| --- | --- |
| `src/lib/` | the shared core: generation, scoring, the typing model, site rules, presets and readings; `src/lib/config/` the configuration model both front ends read |
| `src/components/`, `src/state/`, `src/App.tsx`, `src/main.tsx` | the web app: React UI, and the provider and stores that own state, persistence and generation |
| `src/cli/` | `tep`, the command line: flags, config files, the wizard, output and the clipboard |
| `src/prompts/` | the Fun page's two prompts, the app's and the command line's |
| `build/` | `csp.ts`, the Content-Security-Policy added to the built page |
| `e2e/` | the browser smoke tests (Playwright) |
| `scripts/` | maintenance scripts: linking the CLI, the test titles, the dev stats, the common-password list |
| `docs/` | the decisions, the algorithm flow, specs and plans, the document set and the reviews (`docs/reviews/`) |
| `wayfinder/` | the engineering workspace (Workspace Wayfinder), a development tool with its own Vite config |
| `.agents/skills/`, `.claude/skills/` | the workspace's skills, installed by `pnpm skills:install`, and Claude Code's links to them |
| `vendor/` | the Workspace Wayfinder release tarball the workspace installs from |
| `.github/workflows/` | the checks (`check.yml`), called by CI (`ci.yml`) and the GitHub Pages deploy (`pages.yml`) |

## Stack summary

The concrete stack, one line per concern. `planned` marks a decided replacement or addition that is not built yet;
its Ref names the roadmap phase that delivers it.

### Language and runtime

| Item | Status | Note | Ref |
| --- | --- | --- | --- |
| TypeScript 7 | current | `tsc -b` typechecks the app, the CLI, the build, the scripts and the tests | tsconfig.json |
| Node 24 | current | `engines`; the CLI's only requirement | package.json |
| pnpm 11 | current | `packageManager` | package.json |

### Web app

| Item | Status | Note | Ref |
| --- | --- | --- | --- |
| React 19 | current | | src/main.tsx |
| Vite 8 | current | with `@vitejs/plugin-react` 6 and the CSP plugin | vite.config.ts |
| marked 18 | current | the Fun page's markdown | src/components/FunPage.tsx |
| zxcvbn 4.4.2 | current | the fourth badge, loaded on first use | src/lib/zxcvbnReading.ts |

### Command line

| Item | Status | Note | Ref |
| --- | --- | --- | --- |
| tsdown 0.23 | current | bundles `tep` into one ESM file that needs only Node | tsdown.config.ts |
| @clack/prompts 1 | current | the `tep config` wizard | src/cli/prompter.ts |
| yaml 2 | current | the config file | src/lib/config/yaml.ts |
| zod 4 | current | the config's schema | src/lib/config/check.ts |

### Core package

| Item | Status | Note | Ref |
| --- | --- | --- | --- |
| `@salientform/elegant-passwords` | planned | `src/lib` built and packed as a library, configured by typing mode, preset and overrides | EP-M1.1 |

### Tests

| Item | Status | Note | Ref |
| --- | --- | --- | --- |
| Vitest 5 | current | unit tests, with jsdom 30 and Testing Library | vite.config.ts |
| Playwright 1 | current | browser smoke tests against the build and the dev server | playwright.config.ts |

### Engineering workspace

| Item | Status | Note | Ref |
| --- | --- | --- | --- |
| Workspace Wayfinder 0.3 | current | `@salientform/workspace-wayfinder`, from the tarball in `vendor/` | wayfinder/src/workspace.config.mts |
| TanStack Router 1, TanStack Query 5 | current | the workspace's router and queries, development dependencies only | wayfinder/src/router.tsx |

## Running it

The commands that start, test and build Elegant Passwords, one line each; the steps in full are in [SETUP.md](SETUP.md).

| Command | What it does | Port |
| --- | --- | --- |
| `pnpm dev` | the web app's dev server | 4270 |
| `pnpm build && pnpm preview` | the production build, served | 4271 |
| `pnpm test` | the unit tests (Vitest) | |
| `pnpm typecheck` | the types (`tsc -b`) | |
| `pnpm test:e2e` | the browser smoke tests, against the build and the dev server they start | 4272, 4273 |
| `pnpm build:cli` | builds `tep` into `dist-cli/tep.mjs`; `pnpm tep` runs it, `pnpm link:cli` puts it on the PATH | |
| `pnpm workspace:dev` | the engineering workspace's dev server | 4274 |
| `pnpm workspace:build && pnpm workspace:preview` | the workspace's build, served | 4275 |
| `pnpm workspace:check` | the workspace's checks: documents, reviews and registries | |

All bind to `127.0.0.1`; the ports are this project's block, 4270-4279.

## Deployment

Every push to `main` runs `.github/workflows/pages.yml`: the checks in `check.yml` first, then a build under
`/elegant-password/` (`BASE_PATH`), published to GitHub Pages at https://salientform.github.io/elegant-password/.
With the repository variable `PAGES_DOMAIN` set, the app builds at `/` for a domain of its own instead. `tep` is not
published: `pnpm link:cli` links a checkout's build. The workspace is not deployed.

## Planned migrations

Deliberate, decided changes to the architecture above, each an open roadmap phase. Goal, scope and sequencing for
each live in the roadmap.

- **EP-M1.1 The core package, `@salientform/elegant-passwords`** — [ROADMAP.md](ROADMAP.md#ep-m11-the-core-package-salientformelegant-passwords)
