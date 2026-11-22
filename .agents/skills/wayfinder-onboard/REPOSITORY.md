# wayfinder-onboard in Elegant Passwords

The choices of the onboarding run of 2026-11-22 (Workspace Wayfinder 0.3.0), so the next run starts from them.

## The proposal

`node .agents/skills/wayfinder-onboard/scripts/propose.mjs`:

| Setting | Proposed | From |
| --- | --- | --- |
| `product` | `"Elegant Passwords"` | README.md's title |
| `title` | `"Elegant Passwords Workspace"` | the product |
| `repository.url` | `"https://github.com/SalientForm/elegant-password"` | the origin remote, its SSH host alias resolved by `ssh -G` |
| `areas.audit.idPrefix` | `"EP"` | the initials of elegant-password |
| `areas.readme.sections` | `[]` | no README below the root |
| `content.readmes` | `["README.md"]` | the root README |

## Chosen

- **The app's folder** is `wayfinder/` (the user's choice), a single-package repository, so the app is not a package of
  its own: its dependencies are the root's dev dependencies, and the root scripts `workspace:dev`, `workspace:build`,
  `workspace:preview` and `workspace:typecheck` run it.
- **The branch** is `main`, where specs and plans merge and `pages.yml` deploys from.
- **The ports** are 4274 (dev) and 4275 (preview), from this repository's block, 4270-4279, in the machine's port table
  (`~/.claude/CLAUDE.md`), which already lists them as the workspace's. They are registered in the README's "Use",
  in `docs/ARCHITECTURE.md` and `docs/SETUP.md`. The workspace's Vite config allows the Tailscale Serve host,
  `lean.tail4b6ff1.ts.net`, as the product's does.
- **The header link** goes to the product's dev server, 4270, with no `path`: the workspace is never deployed beside the
  app, so a build shows no link.
- **No Tailwind**: the product has none, so the app imports the kit's compiled `styles.css`.
- **The theme** is the kit's (`startTheme()`, `ThemeToggle`): the product follows the system's colour scheme with CSS
  alone and has no theme provider or control.
- **The agents** are Claude Code and Codex: the skills are in `.agents/skills` (Codex reads it), linked from
  `.claude/skills` (Claude Code), the defaults, so `skillsDir` and `skillLinks` are unset. Git ignores only
  `.claude/worktrees/` and `.claude/settings.local.json`, so the links are tracked.
- **The id prefix** is `EP`, the initials of Elegant Passwords.
- **CI runs the check script**: `.github/workflows/check.yml` runs `pnpm workspace:check` after the install, so it gates
  every branch push, pull request and deploy. Nothing that builds from the repository ignores `vendor/` or `*.tgz`.
- **pnpm**: `pnpm-workspace.yaml` names the kit in `minimumReleaseAgeExclude`.
- **No caching task runner**: the scripts run Vite, tsc and the checks directly, so no inputs needed declaring.
- **The hooks file** (`wayfinder/src/workspace.hooks.mjs`) has `productRoutes` and `navLabels`, read from the `PAGES`
  array of `src/App.tsx`: the product switches pages on the URL hash with no router library.

## The areas

| Area | Form | Why |
| --- | --- | --- |
| Readme | generated | the root README alone |
| Audit | generated | the document set, the reviews, the core package's spec and plan, and the feature audit |
| Features | generated, tests and coverage placeholders | three hash routes and two front ends; the test inventory needs TypeScript 5's compiler API and the repository has TypeScript 7 alone; no test config writes a `json-summary` coverage report |
| API | placeholder | the product has no API: the web app makes no network request and `tep` is local |
| Platform Docs | generated | a drafted page per navigation item, each with its draft placeholder until read |
| Monitor | generated, build-info placeholder | the GitHub Pages deploy and the local dev server; no build-info file is written yet |
| About | generated | the manifest built by `assess-workspace` |

## Verifying

`pnpm workspace:check`, `pnpm workspace:typecheck`, `pnpm workspace:build`, `pnpm skills:install --check`, then
`pnpm typecheck` and `pnpm test`.
