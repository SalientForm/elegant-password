# Architecture

Reviewed: 2026-11-23

## Overview

Elegant Passwords generates passwords that are hard to guess, easy to remember and fast to type: from a site's rules
it suggests passwords that read as a sentence, each with an explanation and its strength figures. It has two front
ends over one shared core: a web app that runs entirely in the browser (deployed to GitHub Pages) and a command line,
`tep`. The core, `src/lib/`, holds every algorithm, rule, preset, label and reading once, in plain TypeScript with no
browser, Node or React; `src/boundaries.test.ts` fails if either front end imports past that line. The design
decisions behind it, with why, are in [decisions.md](decisions.md); the algorithm's steps in
[algorithm-flow.md](algorithm-flow.md).

## Repository layout

| Path | What it holds |
| --- | --- |
| `src/lib/` | the shared core: word pools, the keyboard model, generation, scoring, the readings, the config model (`src/lib/config/`) |
| `src/components/`, `src/state/`, `src/App.tsx`, `src/main.tsx` | the web app: React UI, and the provider that owns state, persistence and generation |
| `src/cli/` | the command line, `tep` (imports only the core, Node, `yaml`, `zod` and `@clack/prompts`) |
| `src/prompts/` | the Fun page's two prompts, the app's and the command line's |
| `build/` | `csp.ts`, the Content-Security-Policy the production build adds |
| `e2e/` | the browser smoke tests (Playwright) |
| `scripts/` | `pnpm` helpers: linking `tep`, the dev statistics, the test titles, the common-password list |
| `docs/` | the document set, the design decisions, the algorithm flow, specs, plans and the workspace's reviews |
| `wayfinder/` | the Engineering Workspace, a Workspace Wayfinder app over this repository's files |
| `vendor/` | the Workspace Wayfinder release tarball the workspace installs from |
| `.agents/skills/`, `.claude/skills/` | the agent skills (Workspace Wayfinder's), and Claude Code's links to them |
| `.github/workflows/` | CI (`ci.yml`), the checks (`check.yml`) and the GitHub Pages deploy (`pages.yml`) |

## Stack summary

The concrete stack, one line per concern. `planned` marks a decided replacement or addition that is not built yet;
its Ref names the roadmap phase that delivers it.

### Runtime and tooling

| Item | Status | Note | Ref |
| --- | --- | --- | --- |
| Node 24 | current | `engines` | package.json |
| pnpm 11 | current | `packageManager` | package.json |
| TypeScript 7 | current | | tsconfig.json |

### Web app

| Item | Status | Note | Ref |
| --- | --- | --- | --- |
| React 19 | current | | src/main.tsx |
| Vite 8 | current | with `@vitejs/plugin-react` 6 and the CSP plugin | vite.config.ts |
| zxcvbn 4.4.2 | current | the fourth badge, loaded on first use | |
| marked 18 | current | | |

### Command line

| Item | Status | Note | Ref |
| --- | --- | --- | --- |
| tsdown 0.23 | current | bundles `tep` into one file, every dependency inlined | tsdown.config.ts |
| zod 4 | current | the config's schema | |
| yaml 2 | current | the config file | |
| @clack/prompts 1 | current | `tep config`'s questions | |

### Core as a package

| Item | Status | Note | Ref |
| --- | --- | --- | --- |
| `@salientform/elegant-passwords` | planned | the core published as a library | EP-M1.1 |

### Tests

| Item | Status | Note | Ref |
| --- | --- | --- | --- |
| Vitest 5 | current | with jsdom 30 and Testing Library | vite.config.ts |
| Playwright 1 | current | Chromium, against the build and the dev server | playwright.config.ts |

### Engineering workspace

| Item | Status | Note | Ref |
| --- | --- | --- | --- |
| Workspace Wayfinder 0.3 | current | with TanStack Router 1 and TanStack Query 5 | wayfinder/vite.config.ts |

## Running it

The commands that start, test and build Elegant Passwords, one line each; the steps in full are in [SETUP.md](SETUP.md).
Every port is in this project's block, 4270-4279, bound to 127.0.0.1.

| Command | What it does | Port |
| --- | --- | --- |
| `pnpm dev` | the web app's dev server | 4270 |
| `pnpm build && pnpm preview` | the built web app | 4271 |
| `pnpm test` | the unit tests (Vitest) | |
| `pnpm typecheck` | the type check (`tsc -b`) | |
| `pnpm test:e2e` | the browser smoke tests, against the build and the dev server | 4272, 4273 |
| `pnpm build:cli` | the command line, `dist-cli/tep.mjs`; `pnpm tep g` runs it | |
| `pnpm workspace:dev` | the Engineering Workspace's dev server | 4274 |
| `pnpm workspace:build && pnpm workspace:preview` | the built workspace | 4275 |
| `pnpm workspace:check` | the workspace's checks | |

## Deployment

Every push to `main` runs `.github/workflows/pages.yml`: the checks in `check.yml`, then a build under
`/elegant-password/` published to GitHub Pages at https://salientform.github.io/elegant-password/ (or at the root of
the domain the repository variable `PAGES_DOMAIN` names). `ci.yml` runs the same checks on every branch push and pull
request. `tep` is not published: `pnpm link:cli` links a checkout's build. The workspace is not deployed.

## Planned migrations

Deliberate, decided changes to the architecture above, each an open roadmap phase. Goal, scope and sequencing for
each live in the roadmap.

- **EP-M1.1 The core as a package, `@salientform/elegant-passwords`** — [ROADMAP.md](ROADMAP.md#ep-m11-the-core-as-a-package-salientformelegant-passwords)
