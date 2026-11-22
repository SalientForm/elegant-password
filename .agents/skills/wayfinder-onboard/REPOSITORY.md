# wayfinder-onboard in Elegant Passwords

The choices of the onboarding run of 2026-11-22 (Workspace Wayfinder 0.2.0), so the next run starts from them.

The proposal (`node .agents/skills/wayfinder-onboard/scripts/propose.mjs`):

| Setting | Proposed | From |
| --- | --- | --- |
| `product` | `"Elegant Passwords"` | README.md's title |
| `title` | `"Elegant Passwords Workspace"` | the product |
| `repository.url` | `"https://github.com/SalientForm/elegant-password"` | the origin remote (git@salientform-github:SalientForm/elegant-password.git), its SSH host resolved by ssh -G |
| `areas.audit.idPrefix` | `"EP"` | the initials of elegant-password; ask the user to confirm |
| `areas.readme.sections` | `[]` | no README below the root |
| `content.readmes` | `["README.md"]` | the root README and the sections |
| `areas.readme.description` | `"The repository README, rendered from source."` | the sections |

## Chosen

- **The app is in `wayfinder/`** (the user's choice; `__WS__` is `wayfinder`, `__TO_ROOT__` `..`): a single-package
  pnpm repository, so the app's packages are root dev dependencies (`@tanstack/react-router`, `@tanstack/react-query`,
  `@tanstack/router-core`; React 19, Vite 8 and `@vitejs/plugin-react` were there already) and the root scripts run it:
  `workspace:dev`, `workspace:build`, `workspace:preview`, `workspace:typecheck`, `workspace:check`, `skills:install`.
- **Ports 4274 (dev) and 4275 (preview)**, from this repository's block of the machine's port table (4270-4279, in
  `~/.claude/CLAUDE.md`, which already lists both for the workspace); 4270-4273 are the product's. The README's "Use"
  lists the workspace's commands with their ports. The dev server also allows the Tailscale Serve host, as the
  product's does (`wayfinder/vite.config.ts`).
- **The header links the product's dev server** (`links`, port 4270). The deployed app is on GitHub Pages, another
  origin, which a header link cannot name.
- **The id prefix is `EP`**, the proposal's (the initials of `elegant-password`); taken without asking, as the user left
  choices not listed to the agent.
- **The branch is `main`**: pull requests merge there and `pages.yml` deploys it.
- **No Tailwind** (none in the repository): the app imports the kit's compiled `styles.css`.
- **The kit's theme**: the product has no theme system of its own (its stylesheet follows `prefers-color-scheme`, with
  no control and no class on `<html>`), so `startTheme()` and `ThemeToggle` stay.
- **Agents: Claude Code and Codex** (the user's answer). Codex reads `.agents/skills`, the skills directory; Claude Code
  reads `.claude/skills`, which gets the links (`skillLinks`' default). Git ignores neither: `.gitignore` ignores only
  `.claude/worktrees/` and `.claude/settings.local.json`.
- **CI runs the check script**: `pnpm workspace:check` is a step of `.github/workflows/check.yml`, which `ci.yml` and
  `pages.yml` call (`src/workflows.test.ts` holds the step list). The committed tarball installs there with no token;
  no ignore file drops `vendor/` or `*.tgz` (no `.dockerignore`, and `.gitignore` names neither), and
  `pnpm-workspace.yaml` excludes the kit from `minimumReleaseAge`.
- **No task runner caches**: no Nx or Turborepo, so nothing declares the workspace's inputs.
- **The hooks file** (`wayfinder/src/workspace.hooks.mjs`) reads the product's pages from `PAGES` in `src/App.tsx`:
  `productRoutes` for the route mirror, `navLabels` for Platform Docs. The product routes by location hash, with no
  router library.
- **`TODO.md` moved to `docs/TODO.md`** (`git mv`) and into the kit's format, its entries numbered `EP-1` to `EP-20`
  in their order; the first of Dossier's three items, planned by the core package's spec and plan, became the
  roadmap's `EP-M1.1` instead of an entry. Every mention of `TODO.md` in the docs and in `src/frameGuard.ts` points at
  the new path and id.

## Areas

| Area | Form | Why |
| --- | --- | --- |
| Readme | generated | the root README; no package READMEs |
| Audit | generated | the document set, the reviews, the core package's spec and plan, and the feature audit |
| Features | generated, `tests` a placeholder, coverage the kit's placeholder | three hash routes with page links; the test inventory needs TypeScript 5's compiler API and the repository has TypeScript 7 alone; no `json-summary` coverage |
| API | placeholder | no OpenAPI document and no API: the app makes no network request |
| Platform Docs | generated, three drafted pages | a public product with navigation, for readers who are not engineers |
| Monitor | placeholder | deployed to GitHub Pages as static files, with no build-info endpoint |
| About | generated | the manifest, built by `assess-workspace` |

No About prose of the repository's own: the kit's defaults are true here (`assess-workspace`'s `REPOSITORY.md`).
