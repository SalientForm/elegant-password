# wayfinder-onboard in Elegant Passwords

The choices of the onboarding run of 2026-11-23, with Workspace Wayfinder 0.3.0 (`vendor/`), so the next run starts
from them. The proposal it started from:

```text
onboard proposals — Elegant Passwords, 1 READMEs

| Setting | Proposed | From |
| --- | --- | --- |
| `product` | `"Elegant Passwords"` | README.md's title |
| `title` | `"Elegant Passwords Workspace"` | the product |
| `repository.url` | `"https://github.com/SalientForm/elegant-password"` | the origin remote (git@salientform-github:SalientForm/elegant-password.git), its SSH host resolved by ssh -G |
| `areas.audit.idPrefix` | `"EP"` | the initials of elegant-password; ask the user to confirm |
| `areas.readme.sections` | `[]` | no README below the root |
| `content.readmes` | `["README.md"]` | the root README and the sections |
| `areas.readme.description` | `"The repository README, rendered from source."` | the sections |
```

## The repository

- **Shape:** one package, pnpm 11 (`pnpm-workspace.yaml` holds settings only), no monorepo tool and no task runner
  that caches. The workspace app is `wayfinder/` (not `workspace/`), its packages the root's dev dependencies; the root
  scripts `workspace:dev`, `:build`, `:preview`, `:typecheck` and `:check` run it.
- **Branch** `main`; **id prefix** `EP`, the initials of `elegant-password`, as proposed.
- **Ports** 4274 (dev) and 4275 (preview), in this project's block of the machine's port table (4270-4279), bound to
  127.0.0.1; registered in the README's Use list and `docs/SETUP.md`. The machine's table outside the repository
  already lists both. The workspace's Vite config allows the Tailscale Serve host, as the product's does.
- **Header link:** the product's dev server, 4270, with no `path`: the two are never served together.
- **No Tailwind:** the app imports the kit's compiled `styles.css`. **No theme system** of the product's own (its
  stylesheet follows `prefers-color-scheme` alone), so the template's `startTheme()` and `ThemeToggle` stay.
- **Agents:** Claude Code and Codex. Codex reads `.agents/skills`, the skills directory; Claude Code reads
  `.claude/skills`, which gets the links (the default `skillLinks`). Git ignores only `.claude/worktrees/` and
  `.claude/settings.local.json`, so the links are tracked.
- **CI** runs the check script: `pnpm workspace:check` is a step of `.github/workflows/check.yml`, and
  `src/workflows.test.ts`, which holds that file's steps, lists it. Nothing that builds from the repository ignores
  `vendor/` or `*.tgz` (no `.dockerignore`, no deploy tool's ignore file).

## The areas

| Area | Form | Why |
| --- | --- | --- |
| Readme | generated | the root README; no README below it |
| Audit | generated | the document set, the one spec and plan, the reviews; a feature audit |
| Features | generated, its tests a placeholder | three hash routes in `src/App.tsx` (`PAGES`, read by the hooks file) and Vitest and Playwright tests; the tests cannot be listed on TypeScript 7 alone, and no test config writes `json-summary` coverage |
| API | placeholder | no HTTP API: the web app's policy refuses every connection and `tep` runs locally |
| Platform Docs | generated | a page per header tab, drafted |
| Monitor | generated, its build info a placeholder | the GitHub Pages deploy (`pages.yml`) is the one environment; the site is static, so the build-info path is on its own origin, and no build writes `build-info.json` yet |
| About | generated | the manifest built by `assess-workspace` |

The Monitor contract (`/elegant-password/build-info.json`, `sha` and `builtAt`) is this run's proposal for the file the
Pages build would write; nothing serves it yet. With a custom domain (`PAGES_DOMAIN`) the app moves to `/`, and the
environment's URLs and the path change with it.

## The documents

`document-repo` moved the root `TODO.md` into `docs/TODO.md` (`git mv`), its entries numbered `EP-1` to `EP-20` in
file order and every mention of it updated (`docs/decisions.md`, the spec and plan, `src/frameGuard.ts`,
`src/lib/appModes.ts`). The core as a package, the first item Dossier asked for, became the roadmap's EP-M1.1, which
the spec and plan name in their Milestone lines.
