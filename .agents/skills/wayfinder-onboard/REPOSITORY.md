# wayfinder-onboard in Elegant Passwords

The choices of the onboarding run of 2026-11-22 (Workspace Wayfinder 0.3.0, from
`vendor/salientform-workspace-wayfinder-0.3.0.tgz`), so the next run starts from them.

## The proposal

`node .agents/skills/wayfinder-onboard/scripts/propose.mjs` (two runs agreed):

| Setting | Proposed | From |
| --- | --- | --- |
| `product` | `"Elegant Passwords"` | README.md's title |
| `title` | `"Elegant Passwords Workspace"` | the product |
| `repository.url` | `"https://github.com/SalientForm/elegant-password"` | the origin remote (git@salientform-github:SalientForm/elegant-password.git), its SSH host resolved by ssh -G |
| `areas.audit.idPrefix` | `"EP"` | the initials of elegant-password; ask the user to confirm |
| `areas.readme.sections` | `[]` | no README below the root |
| `content.readmes` | `["README.md"]` | the root README and the sections |
| `areas.readme.description` | `"The repository README, rendered from source."` | the sections |

## What was chosen

- **The app** is in `wayfinder/` (the user's choice; not `workspace/`), a single-package repository, so the app is
  not a package of its own: its dependencies are the root's dev dependencies (`@tanstack/react-router`,
  `@tanstack/react-query`, `@tanstack/router-core` added; `react`, `react-dom`, `vite` and `@vitejs/plugin-react` kept
  at the repository's versions). Scripts `workspace:dev`, `:build`, `:preview`, `:typecheck` and `:check` in the root
  `package.json`.
- **Branch** `main`, where specs and plans merge. **Id prefix** `EP`, the proposal's.
- **Ports** 4274 (dev) and 4275 (preview), from this project's block of the machine's port table (4270-4279), which
  already assigns them to the workspace; registered in the README's "Use" commands, `docs/ARCHITECTURE.md` and
  `docs/SETUP.md`. The Vite config adds the Tailscale Serve host to `allowedHosts`, as the product's own dev server does.
- **Header link** to the product's dev server, port 4270. No `path`: the product is deployed on GitHub Pages, another
  origin, and the workspace is not deployed.
- **No Tailwind** in the repository: the app imports the kit's compiled `styles.css`.
- **Theme:** the product follows the system setting through CSS alone, with no theme system or control, so the
  workspace keeps the kit's `startTheme()` and `ThemeToggle`.
- **Agents:** Claude Code and Codex. Codex reads `.agents/skills`, the skills directory; Claude Code reads
  `.claude/skills`, the default `skillLinks`, so neither setting is written. Git ignores neither directory
  (`.gitignore` ignores only `.claude/worktrees/` and `.claude/settings.local.json`).
- **CI** runs the check script: `pnpm workspace:check` in `.github/workflows/check.yml`, after the unit tests, with
  `src/workflows.test.ts` holding the step. Nothing that builds from the repository ignores `vendor/` or `*.tgz`.
- **No task runner** caches the workspace's tasks (plain pnpm scripts), so no inputs are declared.
- **Hooks file** `wayfinder/src/workspace.hooks.mjs`: the web app has no router library, so `productRoutes` and
  `navLabels` read the `PAGES` list in `src/App.tsx` (the three hash pages, which are also the header's navigation).
- **The TODO list** moved from the root `TODO.md` to `docs/TODO.md` (`git mv`), its entries numbered EP-1 to EP-20 in
  their old order; its first entry, the core package, is planned and became the roadmap's EP-M1.1. Mentions of
  `TODO.md` in `docs/decisions.md`, the spec, the plan and `src/frameGuard.ts` were updated.

## The areas

| Area | Form | Why |
| --- | --- | --- |
| Readme | generated | the root README; no package READMEs |
| Audit | generated | the document set, one spec and its plan, the reviews; a feature audit |
| Features | generated, tests a placeholder | three hash pages and `tep`; the test inventory needs TypeScript 5's compiler API and the repository is on TypeScript 7 alone; coverage is not measured (no `json-summary` report) |
| API | placeholder | no API, and no OpenAPI 3 JSON document |
| Platform Docs | generated | a page per page of the web app, drafted and still marked as drafts |
| Monitor | generated, Build a placeholder | one environment, GitHub Pages; no build-info file (the product has no API) |
| About | generated | the manifest, built by assess-workspace |
