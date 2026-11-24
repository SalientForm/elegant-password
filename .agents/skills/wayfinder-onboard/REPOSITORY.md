# wayfinder-onboard in Elegant Passwords

The onboarding ran on 2026-11-23, installing `@salientform/workspace-wayfinder` 0.3.0 from
`vendor/salientform-workspace-wayfinder-0.3.0.tgz`. Its proposal (`scripts/propose.mjs`):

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

judged: repository.branch — the branch work integrates into; ask when unsure (origin's default is main)
judged: ports — two free ports from the repository's port rules, else a ledger, else 20000–32767 (the skill's §1)
judged: links — the repository's other front ends, with their dev ports and deployed paths
judged: areas.monitor — the deployed environments, from the deployment files; a placeholder without any
judged: areas.readme.sections — drop a section whose READMEs are not the repository's packages or libraries
```

## What was chosen, and why

| Choice | Value | Why |
| --- | --- | --- |
| Package manager, layout | pnpm 11, one package | the root `package.json`; `pnpm-workspace.yaml` holds settings only |
| The app's folder (`__WS__`) | `wayfinder/` | the user's choice (not `workspace/`) |
| The kit | a root dev dependency, `file:vendor/salientform-workspace-wayfinder-0.3.0.tgz` | committed tarball; `minimumReleaseAgeExclude` names it in `pnpm-workspace.yaml` |
| Branch | `main` | specs and plans merge there; the Pages deploy runs from it |
| Id prefix | `EP` | the initials of `elegant-password`, as proposed |
| Ports | dev 4274, preview 4275, on 127.0.0.1 | this repository's block of the machine's port table (4270-4279): 4270 to 4273 are the app's and its smoke tests'. Both were free |
| Header links | `Elegant Passwords`, port 4270, no `path` | the product's dev server; the workspace is never deployed beside the product |
| Tailscale | `allowedHosts: ['lean.tail4b6ff1.ts.net']` for the dev server and the preview (`wayfinder/vite.config.ts`) | the product's own dev server allows the same host |
| Tailwind | none | the product uses plain CSS; the app imports the kit's compiled `styles.css` |
| Theme | the kit's (`startTheme()`, `ThemeToggle`) | the product follows `prefers-color-scheme` alone, with no provider or control of its own |
| Agents | Claude Code and Codex: skills in `.agents/skills` (Codex), linked from `.claude/skills` (Claude Code), the defaults | the user's answer. Git ignores only `.claude/worktrees/` and `.claude/settings.local.json`, so the links are tracked |
| Task runner | none | no Nx, Turborepo or other caching runner |
| CI | `pnpm workspace:check` in `.github/workflows/check.yml`, after the typecheck; `src/workflows.test.ts`, which holds the workflow's steps, lists it too | the user's choice. No ignore file of a build drops `vendor/` or `*.tgz` (no `.dockerignore`; Pages uploads `dist/` only) |
| Hooks file | `wayfinder/src/workspace.hooks.mjs`: `productRoutes` and `navLabels` | the product has no router library: `src/App.tsx` picks its page from the hash and lists them in `PAGES`, its columns in `COLUMNS` |
| About prose | none of the repository's own | the kit's defaults say nothing untrue here |

## The areas

| Area | Form | Why |
| --- | --- | --- |
| Readme | generated | the root README only; no package READMEs |
| Audit | generated, with a feature audit | the document set, the reviews and the two specs and plans; `assess-audit` and `assess-feature-audit` |
| Features | generated; its tests and coverage placeholders | five features from the three pages, `tep` and the planned package. Tests: the repository is on TypeScript 7, whose package has no compiler API. Coverage: no test config writes a `json-summary` |
| API | placeholder | no API and no network at all (`build/csp.ts`), no OpenAPI document |
| Platform Docs | generated, three drafted pages | one per page of the product; each opens with the draft placeholder until a person reads it |
| Monitor | generated; its build info a placeholder | two environments, GitHub Pages and the local dev server, each `apiUrl` the site under its base, since the product has no API; the kit's contract `path: '/build-info.json'` is proposed, but the build does not write it yet |
| About | generated | the manifest, built by `assess-workspace` |

## Run in this repository

- The workspace: `pnpm workspace:dev` (4274), `pnpm workspace:build`, `pnpm workspace:preview` (4275),
  `pnpm workspace:typecheck`, `pnpm workspace:check`.
- The product's own checks still apply: `pnpm typecheck`, `pnpm test`, `pnpm test:e2e`.
- The machine's port table (outside this repository) already lists 4274 and 4275 for Workspace Wayfinder in this
  repository's block; record any change there too.
