# wayfinder-onboard in Elegant Passwords

The choices of the onboarding run of 2026-11-22 (Workspace Wayfinder 0.3.0, from
`vendor/salientform-workspace-wayfinder-0.3.0.tgz`), so the next run starts from them.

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

## Discovery

| Question | Answer |
| --- | --- |
| Package manager, workspaces | pnpm 11.5.0, a single package; `pnpm-workspace.yaml` holds settings only (now `minimumReleaseAgeExclude` for the kit) |
| Workspace app | `wayfinder/` (the user's choice, not `workspace/`), run by the root scripts `workspace:dev`, `:build`, `:preview` and `:typecheck` |
| Branch | `main`, where specs and plans merge |
| Id prefix | `EP`, as proposed |
| Ports | the workspace's dev server 4274 and preview 4275, given by the user: this repository's block of the machine's port table (4270-4279), free when checked (`ss -tlnp`). The product holds 4270 (dev) and 4271 (preview), Playwright 4272 and 4273 |
| Other apps | the product's dev server, linked in the header (`links`, port 4270, no `path`: the product deploys alone to GitHub Pages) |
| READMEs | the root README only; no sections |
| Tailwind | none: the app imports the kit's compiled `styles.css` |
| Theme | the product follows the system colour scheme with no control and no provider, so the workspace uses the kit's theme (`startTheme()`, `ThemeToggle`) |
| Router and navigation | no router library: `src/App.tsx` reads the hash (`#/`, `#/scoring`, `#/fun`) and its `PAGES` table is the navigation. The hooks file reads that table for `productRoutes` and `navLabels` |
| API | none (client-side only, a Content-Security-Policy with no network) |
| CI | `.github/workflows/check.yml` (called by `ci.yml` and `pages.yml`). The user asked for CI to run the check script: `pnpm workspace:check` runs there after `pnpm test`. Nothing that builds from the repository ignores `vendor/` or `*.tgz` |
| Tests and coverage | Vitest (unit, `pnpm test`) and Playwright (`e2e/`); no `json-summary` coverage; TypeScript 7 alone, so the Features area's tests are a placeholder |
| Docs | specs in `docs/specs`, plans in `docs/plans` (one each, the core package); a root `TODO.md`, moved to `docs/TODO.md` in the kit's format; `docs/decisions.md` and `docs/algorithm-flow.md` stay as they are |
| Skills directory | `.agents/skills` (the default) |
| Agents | Claude Code and Codex. Codex reads `.agents/skills`; Claude Code reads `.claude/skills`, which links each kit skill (`skillLinks` left at its default). Git ignores only `.claude/worktrees/` and `.claude/settings.local.json`, so the links are tracked |
| Task runner | none that caches: the scripts run Vite and node directly |

## The areas

| Area | Form | Why |
| --- | --- | --- |
| Readme | generated | the root README |
| Audit | generated | the document set, the reviews, the spec and plan, and the feature audit |
| Features | generated, tests a placeholder | three hash routes and the shared core; the test inventory needs TypeScript 5's compiler API, and the repository is on TypeScript 7 alone; coverage is the kit's placeholder (no `json-summary` report) |
| API | placeholder | no API and no OpenAPI document |
| Platform Docs | generated | one drafted page per navigation item, each opening with the draft placeholder until a person reads it |
| Monitor | generated, build info a placeholder | the GitHub Pages deployment and the local dev server. The product is a static site with no API, so each environment's `apiUrl` is the site itself, where a `build-info.json` would be published; the build publishes none yet |
| About | generated | the built manifest; no prose of the repository's own |

## Other choices

- **Ports registered** in the README's "Use" commands, `docs/SETUP.md` and `docs/ARCHITECTURE.md`. The machine's port
  table is outside the repository and was not edited (it already lists 4274 and 4275 for this repository).
- **Remote access:** the workspace's Vite config allows `lean.tail4b6ff1.ts.net`, as the product's does, for
  Tailscale Serve on `:4274`.
- **The README's undo command** for an accidental `pnpm link` no longer deletes `pnpm-workspace.yaml`, which now
  holds the kit's release-age exclusion.
- **Mentions of the old `TODO.md`** in `docs/decisions.md`, the spec, the plan and `src/frameGuard.ts` now name
  `docs/TODO.md`.
