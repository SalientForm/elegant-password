# Architecture

Reviewed: 2026-11-23

## Overview

Elegant Passwords generates passwords that are hard to guess, easy to remember and fast to type: they read as a
sentence, fit a site's rules and come with an explanation and four strength readings. It has two front ends over one
shared core: a web app that runs entirely in the browser and sends nothing anywhere, published on GitHub Pages, and
`tep`, a command line for Linux and macOS that makes and scores the same passwords. Its users are anyone choosing a
password; Dossier v1 is to use the core as a package (EP-M1.1).

## Repository layout

| Path | What it holds |
| --- | --- |
| `src/lib/` | the shared core: every algorithm, rule, preset, label and reading, plain TypeScript with no browser, Node or React |
| `src/lib/config/` | the configuration model `tep` writes (version 2), its schema and YAML text |
| `src/state/` | the web app's provider, persistence and origin rules |
| `src/components/` | the web app's React UI |
| `src/prompts/` | the Fun page's two prompts |
| `src/cli/` | `tep`, the command line (imports only the core, Node, `yaml`, `zod` and `@clack/prompts`) |
| `src/App.tsx`, `src/main.tsx` | the web app's shell and entry; the page is chosen from the URL's hash |
| `build/` | the Content-Security-Policy added at build time |
| `e2e/` | the Playwright smoke tests |
| `scripts/` | the repository's scripts: linking `tep`, the test titles, dev statistics, the common-password list |
| `docs/` | the document set, the algorithm flow, the design decisions, specs, plans and reviews |
| `wayfinder/` | the engineering workspace (Workspace Wayfinder), its own small Vite app |
| `.agents/skills/` | the Workspace Wayfinder skills, linked from `.claude/skills/` |
| `vendor/` | the Workspace Wayfinder release tarball the workspace installs from |
| `.github/workflows/` | CI: the checks, and the GitHub Pages deploy |

## Stack summary

The concrete stack, one line per concern. `planned` marks a decided replacement or addition that is not built yet;
its Ref names the roadmap phase that delivers it.

### Runtime and tooling

| Item | Status | Note | Ref |
| --- | --- | --- | --- |
| Node 24 | current | `engines` | package.json |
| pnpm 11 | current | `packageManager` | package.json |
| TypeScript 7 | current | `tsc -b` typechecks | tsconfig.json |

### Web app

| Item | Status | Note | Ref |
| --- | --- | --- | --- |
| React 19 | current | | src/main.tsx |
| Vite 8 | current | dev server, build, the CSP plugin | vite.config.ts |
| marked 18 | current | the Fun page's markdown | src/components/FunPage.tsx |
| zxcvbn 4 | current | the fourth badge, loaded on first use | src/components/useZxcvbn.ts |

### Command line

| Item | Status | Note | Ref |
| --- | --- | --- | --- |
| tsdown 0.23 | current | bundles `dist-cli/tep.mjs` | tsdown.config.ts |
| yaml 2 | current | the config file | src/lib/config/yaml.ts |
| zod 4 | current | the config's schema | src/lib/config/check.ts |
| @clack/prompts 1 | current | `tep config`'s questions | src/cli/prompter.ts |

### Package

| Item | Status | Note | Ref |
| --- | --- | --- | --- |
| `@salientform/elegant-passwords` | planned | the core as an npm package | EP-M1.1 |

### Tests

| Item | Status | Note | Ref |
| --- | --- | --- | --- |
| Vitest 5 | current | unit tests, jsdom | vite.config.ts |
| Testing Library (React 16) | current | component tests | |
| Playwright 1 | current | smoke tests against the build and the dev server | playwright.config.ts |

### Engineering workspace

| Item | Status | Note | Ref |
| --- | --- | --- | --- |
| Workspace Wayfinder 0.3 | current | from the tarball in `vendor/` | wayfinder/vite.config.ts |
| TanStack Router 1, TanStack Query 5 | current | the workspace app's router and Monitor's requests | wayfinder/src/router.tsx |

## Running it

The commands that start, test and build Elegant Passwords, one line each; the steps in full are in [SETUP.md](SETUP.md).

| Command | What it does | Port |
| --- | --- | --- |
| `pnpm dev` | the web app's dev server | 4270 |
| `pnpm build && pnpm preview` | the production build, served | 4271 |
| `pnpm typecheck` | typechecks everything | |
| `pnpm test` | the unit tests (Vitest) | |
| `pnpm test:e2e` | the browser smoke tests (Playwright), against the build and the dev server | 4272, 4273 |
| `pnpm build:cli` | builds `tep`, `dist-cli/tep.mjs`; `pnpm tep g` runs it | |
| `pnpm link:cli` | builds `tep` and links it into `~/.local/bin` | |
| `pnpm workspace:dev` | the engineering workspace's dev server | 4274 |
| `pnpm workspace:build && pnpm workspace:preview` | the workspace built, served | 4275 |
| `pnpm workspace:check` | the workspace's checks: documents, reviews, registries | |

## Deployment

Every push to `main` runs `.github/workflows/pages.yml`: the checks (`check.yml`), then a build under
`/elegant-password/` published to GitHub Pages at https://salientform.github.io/elegant-password/. With the repository
variable `PAGES_DOMAIN` set it builds at `/` for a domain of its own. `ci.yml` runs the same checks on every other
branch push and pull request. `tep` is not published: `pnpm link:cli` links a checkout's build. The workspace is not
deployed.

## Planned migrations

Deliberate, decided changes to the architecture above, each an open roadmap phase. Goal, scope and sequencing for
each live in the roadmap.

- **EP-M1.1 The core as an npm package, configured by mode, preset and overrides** — [ROADMAP.md](ROADMAP.md#ep-m11-the-core-as-an-npm-package-configured-by-mode-preset-and-overrides)
- **EP-M1.3 One sentence mode: one UI and one algorithm** — [ROADMAP.md](ROADMAP.md#ep-m13-one-sentence-mode-one-ui-and-one-algorithm)
