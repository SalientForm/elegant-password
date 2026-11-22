# assess-workspace in Elegant Passwords

The first run's proposal (2026-11-22, `node .agents/skills/assess-workspace/scripts/propose.mjs`, before `--write`):

| Setting | Proposed | From |
| --- | --- | --- |
| `content.readmes` | `["README.md"]` | the files the areas read |
| `content.markdown` | `["*.md","docs/*.md","docs/plans/**/*.md","docs/platform/*.md","docs/specs/**/*.md","docs/workspace/*.md"]` | the files the areas read |
| `content.skills` | `[".agents/skills/{assess-*,document-repo,todo,wayfinder-onboard}/SKILL.md",".agents/skills/{assess-*,document-repo,todo,wayfinder-onboard}/scripts/*.mjs",".agents/skills/{assess-*,document-repo,todo,wayfinder-onboard}/REPOSITORY.md","package.json"]` | the files the areas read |
| `content.reviews` | `["docs/reviews/**/*.md","docs/reviews/.agents/**/*.md"]` | the files the areas read |
| `content.features` | `["docs/features/*.md","wayfinder/src/product-routes.json"]` | the files the areas read |
| `content.audit` | `["wayfinder/src/feature-audit.json"]` | the files the areas read |
| `content.sources` | `["wayfinder/src/about-manifest.ts"]` | the files the areas read |

judged: areas.about.prose — a file of the repository's own only where the kit's default prose says something untrue for it

would write: wayfinder/src/about-manifest.ts — the About manifest (rebuilt) (run with --write)

## What was judged, and why

- **`content`:** written as proposed: `markdown` gained `docs/platform/*.md`, and `features` and `audit` were added for
  the catalogue, the route mirror and the feature audit.
- **About prose:** none of the repository's own. The kit's defaults for `overview`, `shell`, `skills` and each area
  say nothing untrue here; the Features area's tests and coverage, which this repository cannot fill yet, show as
  placeholders on its own pages.
- **The manifest** is built by `propose.mjs --write`; rebuild it after any change to the config, the check script or
  the installed skills.

## This repository's rules

- Verify with `pnpm workspace:check`, `pnpm workspace:typecheck` and `pnpm workspace:build`, then click through
  `/about` on `pnpm workspace:dev` (http://127.0.0.1:4274).
