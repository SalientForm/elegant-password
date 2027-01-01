# Architecture

Reviewed: 2027-01-01

## Overview

Elegant Passwords generates passwords that are hard to guess, easy to remember and fast to type: given a site's rules,
it suggests passwords that read as a sentence, each with an explanation and four readings. It is a client-side web
app, deployed to GitHub Pages, and a command line, `tep`, that make and score passwords through one shared core; no
server, API or database is involved, and nothing a user types leaves the browser or the terminal. It is for anyone
choosing a password, and its core is also a library for other products, `@salientform/elegant-passwords` (Dossier's
password dialog), built and packed from `src/lib` but not yet on npm.

## Repository layout

| Path | What it holds |
| --- | --- |
| `src/lib/` | the shared core: every algorithm, in plain TypeScript with no browser, Node or React; `src/lib/index.ts` is the package's API |
| `src/catalog/` | the configuration library, the catalogue: the data the core reads (word lists, grammar, swaps, the keyboard layout, presets, scoring tables, limits, the rules-text vocabulary and every message), as JSON checked by a zod schema, loaded by each front end at startup |
| `src/state/`, `src/components/`, `src/App.tsx`, `src/pages.ts`, `src/main.tsx` | the web app: the provider that owns state and persistence, and the React UI |
| `src/cli/` | the command line, `tep` (imports only the core, Node, `yaml`, `zod` and `@clack/prompts`) |
| `src/prompts/` | the Fun page's two rebuild prompts, the app's and the command line's |
| `packages/core/` | the library's `package.json`, README and tsdown config, built from `src/lib` |
| `build/` | the Content-Security-Policy added at build time |
| `public/` | files the build copies as they are: `color-scheme.js`, which sets the `dark` class on `<html>` from the OS setting before first paint (dark mode is that class, never a media query; `docs/decisions.md`, Rendering) |
| `e2e/` | the browser smoke tests (Playwright) |
| `scripts/` | `pnpm link:cli`, the development statistics, the common-password list and the test titles |
| `docs/` | the algorithm flow, the design decisions, the document set, and specs and plans while they are worked on |
| `workspace/` | the engineering workspace (Workspace Wayfinder), a development tool outside the app's build and dependencies: a git submodule, the private repository `SalientForm/elegant-password-ww`, which also holds the reviews of the markdown files |
| `.agents/skills/`, `.claude/skills/` | the workspace's skills, and Claude Code's links to them |
| `.github/workflows/` | `check.yml`, called by `ci.yml` (branches and pull requests) and `pages.yml` (the deploy) |

Each part's README lists its modules: [`src/lib/`](../src/lib/README.md), [`src/catalog/`](../src/catalog/README.md), [`src/components/`](../src/components/README.md),
[`src/state/`](../src/state/README.md) and [`src/cli/`](../src/cli/README.md); [`packages/core/`](../packages/core/README.md)
is the library's API.

## Stack summary

The concrete stack, one line per concern. `planned` marks a decided replacement or addition that is not built yet;
its Ref names the roadmap phase that delivers it.

### Runtime and tooling

| Item | Status | Note | Ref |
| --- | --- | --- | --- |
| Node 24 | current | `engines`, and the CLI's only requirement once built | package.json |
| pnpm 11 | current | `packageManager` | package.json |
| TypeScript 7 | current | `tsc -b` | tsconfig.json |

### Web app

| Item | Status | Note | Ref |
| --- | --- | --- | --- |
| React 19 | current | | src/main.tsx |
| Vite 8 | current | dev server and build; serves the build for the e2e tests on a one-off port | vite.config.ts |
| marked 18 | current | the Fun page's markdown | src/components/FunPage.tsx |

### Core

| Item | Status | Note | Ref |
| --- | --- | --- | --- |
| zod 4 | current | the config's schema and the catalogue's, in the web app too | src/lib/config |
| The catalogue | current | the core's data as JSON in `shared/`, `layouts/<id>/` and `languages/<code>/`, checked at startup and read through `src/lib/catalog.ts`; English and US QWERTY bundled | src/catalog/README.md |
| yaml 2 | current | the config as YAML text | src/lib/config |
| zxcvbn 4.4.2 | current | the fourth badge, loaded on first use, on its own entry | src/lib/zxcvbnEntry.ts |
| tsdown 0.23 | current | bundles the CLI, and builds the library (`packages/core/tsdown.config.ts`) to ESM with type declarations | tsdown.config.ts |
| `@salientform/elegant-passwords` 0.1.0 | current | the core as a library, packed from a checkout, not on npm | packages/core/package.json |

### Command line

| Item | Status | Note | Ref |
| --- | --- | --- | --- |
| @clack/prompts 1 | current | `tep config`'s questions | src/cli/prompter.ts |

### Tests

| Item | Status | Note | Ref |
| --- | --- | --- | --- |
| Vitest 5 | current | unit tests, jsdom where a test needs a page; the prose scan reads the code with Vite's parser | vite.config.ts |
| Testing Library | current | React and user-event | |
| Playwright 1 | current | browser smoke tests against the build and the dev server | playwright.config.ts |

### Engineering workspace

| Item | Status | Note | Ref |
| --- | --- | --- | --- |
| Workspace Wayfinder 0.9 | current | the submodule's own install, from the tarball in `workspace/vendor/` | .gitmodules |
| TanStack Router 1 | current | the workspace's router (`workspace/src/router.tsx`, in the submodule) | .gitmodules |

### Deployment

| Item | Status | Note | Ref |
| --- | --- | --- | --- |
| GitHub Actions | current | the checks, then the deploy | .github/workflows/check.yml |
| GitHub Pages | current | the built app | .github/workflows/pages.yml |

## Running it

The commands that start, test and build Elegant Passwords, one line each; the steps in full are in [SETUP.md](SETUP.md).
The ports are the project's block, 4270-4279, bound to `127.0.0.1`.

| Command | What it does | Port |
| --- | --- | --- |
| `pnpm dev` | the web app's dev server | 4270 |
| `pnpm test` | the unit tests (Vitest) | |
| `pnpm typecheck` | the types (`tsc -b`) | |
| `pnpm test:e2e` | the browser smoke tests, against the build and the dev server they start | 14272, 14273 |
| `pnpm build:cli`, `pnpm tep g` | the command line, `dist-cli/tep.mjs`, and a run of it | |
| `pnpm link:cli` | builds `tep` and links `~/.local/bin/tep` to it | |
| `pnpm build:package`, `pnpm pack:package` | the library, into `packages/core/dist/`, and its tarball | |
| `pnpm -C workspace dev` | the engineering workspace's dev server | 4274 |
| `pnpm -C workspace check` | the workspace's checks: reviews, the document set, the skills, the feature catalogue, the feature audit, the CLI pages and the Platform pages; not run by CI | |

## Deployment

Every push to `main` runs `.github/workflows/pages.yml`: the checks in `check.yml` (types, the unit tests,
both builds and the browser smoke tests), then a build under `/elegant-password/` published to
GitHub Pages at https://salientform.github.io/elegant-password/. With the repository variable `PAGES_DOMAIN` set, it
builds at `/` for a domain of the app's own and writes `dist/CNAME`. `ci.yml` runs the same checks on every branch
push and pull request. The command line is not published: `pnpm link:cli` installs it from a checkout. The workspace is
not deployed.

## Planned migrations

Deliberate, decided changes to the architecture above, each an open roadmap phase. Goal, scope and sequencing for
each live in the roadmap.

None: the roadmap has no open phase.
