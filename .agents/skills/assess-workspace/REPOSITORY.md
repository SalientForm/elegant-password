# assess-workspace in Elegant Passwords

The first run's proposal (2026-11-22, `node .agents/skills/assess-workspace/scripts/propose.mjs`), written into
`content` in `wayfinder/src/workspace.config.mts`:

workspace proposals — 7 content collections, the About manifest to rebuild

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

The manifest, `wayfinder/src/about-manifest.ts`, is built by `propose.mjs --write`; never edit it.

## What was judged

The About prose of the repository's own, in `docs/workspace/`, where the kit's default says something untrue here:

- `monitor.md`: the default speaks of a build-info endpoint every environment's API serves; Elegant Passwords has no
  API, and its build information would be a file the GitHub Pages deploy writes.
- `features.md`: the default describes the tests and coverage on every feature page; here the tests are a placeholder
  (TypeScript 7 alone) and coverage is not measured, and one live feature, `tep`, has no page.

The defaults for `overview`, `shell`, `skills`, `readme`, `audit`, `api` and `platform-docs` are true as they stand.

## Verifying

```bash
node .agents/skills/assess-workspace/scripts/check-about.mjs
node .agents/skills/assess-workspace/scripts/propose.mjs --write   # after the config, the check script or the skills change
pnpm workspace:dev   # http://127.0.0.1:4274/about, every page
```
