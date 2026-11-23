# wayfinder-onboard in Elegant Passwords

The choices of the onboarding run on 2026-11-23 (Workspace Wayfinder 0.3.0), so the next run starts from them.

## Discovery

| Question | Answer | From |
| --- | --- | --- |
| Package manager, monorepo | pnpm 11, a single package; `pnpm-workspace.yaml` holds settings only | `package.json`, `pnpm-workspace.yaml` |
| Product, title | Elegant Passwords, "Elegant Passwords Workspace" | `propose.mjs` (README's title) |
| Repository URL | https://github.com/SalientForm/elegant-password | the origin remote, its SSH alias resolved by `ssh -G` |
| Branch | `main`, where work merges | `git log`, the deploy (`pages.yml` runs on `main`) |
| Workspace folder | `wayfinder/` (`__WS__`) | the user's choice |
| Id prefix | `EP` | `propose.mjs` (the initials of elegant-password); not asked of the user in this run |
| Ports | 4274 dev, 4275 preview, bound to 127.0.0.1 | the machine's port table: this repository's block is 4270-4279, and 4274/4275 are reserved there for the workspace; both were free |
| Header links | Elegant Passwords, the product's dev server on 4270, no `path` (never served beside the workspace) | `vite.config.ts` |
| READMEs | the root README only; `areas.readme.sections` is empty | `propose.mjs` |
| Tailwind | none: the app imports the kit's compiled `styles.css` | no `tailwindcss` in `package.json`, no `@import 'tailwindcss'` |
| Theme | the kit's (`startTheme()`, `ThemeToggle`): the product follows `prefers-color-scheme` with no theme provider or control of its own | `src/styles.css`, `src/App.tsx` |
| Router | none: three hash pages from `PAGES` in `src/App.tsx`, read by the hooks file | `src/App.tsx` |
| API | none: a static browser app and a local command line | no OpenAPI document, no `fetch` in `src/` |
| CI | `.github/workflows/check.yml` runs `pnpm workspace:check` after the unit tests (the user's answer); nothing ignores `vendor/` or `*.tgz` | the workflows; no `.dockerignore` |
| Task runner that caches | none (plain pnpm scripts), so nothing to declare | `package.json` |
| Tests | Vitest (`pnpm test`) and Playwright (`e2e/`); no `json-summary` coverage | `vite.config.ts`, `playwright.config.ts` |
| Docs | specs `docs/specs`, plans `docs/plans`; the root `TODO.md` moved to `docs/TODO.md` | the tree |
| Agents | Claude Code and Codex (the user's answer): `.agents/skills` (Codex) and a link per skill in `.claude/skills` (Claude Code), the defaults; git ignores only `.claude/worktrees/` and `.claude/settings.local.json` | `.gitignore` |

## Areas

| Area | Form | Why |
| --- | --- | --- |
| Readme | generated | the root README |
| Audit | generated | the document set, the reviews, one spec and plan (EP-M1.1), the feature audit |
| Features | generated; its tests and coverage placeholders | the three hash pages and the feature catalogue; the test inventory needs TypeScript 5's compiler API and the repository is on TypeScript 7 alone; no test config writes `json-summary` coverage |
| API | placeholder | no OpenAPI document and no API |
| Platform Docs | generated, six drafted pages | the app's navigation (three pages, three phone tabs); each page opens with the draft placeholder until a person reads it |
| Monitor | generated; its Build card a placeholder | one environment, the GitHub Pages site; the app has no API, so its build-info would be a static file on the site's origin, which `pages.yml` does not write yet |
| About | generated | the manifest, built by `assess-workspace`; no prose of the repository's own |

## Registered

- The workspace's commands and ports are in the README's "Use" section, `docs/SETUP.md` and `docs/ARCHITECTURE.md`
  ("Running it"); the Tailscale Serve host is allowed in `wayfinder/vite.config.ts`, as for the product.
- The machine's port table (outside the repository) already lists 4274 and 4275 for this repository's workspace;
  nothing there was edited.

## Verifying

`pnpm workspace:check`, `pnpm workspace:typecheck`, `pnpm workspace:build`, `pnpm skills:install --check`, then the
repository's own `pnpm typecheck` and `pnpm test`.
