# assess-workspace in Elegant Passwords

The first run's proposal (`node .agents/skills/assess-workspace/scripts/propose.mjs`, 2026-11-22), written into
`wayfinder/src/workspace.config.mts` `content` as proposed:

| Setting | Proposed | From |
| --- | --- | --- |
| `content.readmes` | `["README.md"]` | the files the areas read |
| `content.markdown` | `["docs/*.md","docs/plans/**/*.md","docs/platform/*.md","docs/specs/**/*.md","docs/workspace/*.md"]` | the files the areas read |
| `content.skills` | the kit skills' `SKILL.md`, `scripts/*.mjs` and `REPOSITORY.md` under `.agents/skills`, and `package.json` | the files the areas read |
| `content.reviews` | `["docs/reviews/**/*.md","docs/reviews/.agents/**/*.md"]` | the files the areas read |
| `content.features` | `["docs/features/*.md"]` | the files the areas read |
| `content.audit` | `["wayfinder/src/feature-audit.json","wayfinder/src/product-routes.json"]` | the files the areas read |
| `content.sources` | `["wayfinder/src/about-manifest.ts"]` | the files the areas read |

`propose.mjs --write` built the About manifest, `wayfinder/src/about-manifest.ts`.

## Judged

- **The `platform` collection** written before this run was dropped: `content.markdown` covers `docs/platform/*.md`.
- **About prose**: one file of the repository's own, `docs/workspace/monitor.md`. The kit's default says the
  build-info endpoint is served by every environment's API; Elegant Passwords has no API, and its build-info would be a
  file beside the static app. The other defaults are true here.

## Verifying

`node .agents/skills/assess-workspace/scripts/check-about.mjs`, then `pnpm workspace:check`; rebuild the manifest
after the config, the check script or the installed skills change.
