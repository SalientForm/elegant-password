# assess-workspace in Elegant Passwords

The first run's proposal (`node .agents/skills/assess-workspace/scripts/propose.mjs`, 2026-11-22):

| Setting | Proposed | From |
| --- | --- | --- |
| `content.readmes` | `["README.md"]` | the files the areas read |
| `content.markdown` | `["docs/*.md","docs/plans/**/*.md","docs/platform/*.md","docs/specs/**/*.md","docs/workspace/*.md"]` | the files the areas read |
| `content.skills` | `[".agents/skills/{assess-*,document-repo,todo,wayfinder-onboard}/SKILL.md",".agents/skills/{assess-*,document-repo,todo,wayfinder-onboard}/scripts/*.mjs",".agents/skills/{assess-*,document-repo,todo,wayfinder-onboard}/REPOSITORY.md","package.json"]` | the files the areas read |
| `content.reviews` | `["docs/reviews/**/*.md","docs/reviews/.agents/**/*.md"]` | the files the areas read |
| `content.features` | `["docs/features/*.md"]` | the files the areas read |
| `content.audit` | `["wayfinder/src/feature-audit.json","wayfinder/src/product-routes.json"]` | the files the areas read |
| `content.sources` | `["wayfinder/src/about-manifest.ts"]` | the files the areas read |

judged: areas.about.prose — a file of the repository's own only where the kit's default prose says something untrue for it

content.platform is the repository's own collection: keep it if a page reads it

would write: wayfinder/src/about-manifest.ts — the About manifest (rebuilt) (run with --write)

## Judged

- **The collections are the proposal's**, written as proposed. The `platform` collection the Platform Docs first run
  had added went: the proposal covers `docs/platform/*.md` in `markdown`.
- **No About prose of the repository's own** (`docs/workspace/` is empty): the kit's defaults for `overview`, `shell`,
  `skills` and each area were read on 2026-11-22, and none says anything untrue here. Each speaks conditionally of what
  a repository may lack (package READMEs, implemented specs, CI), which covers this one: no package READMEs, specs
  deleted once built, and the check script run in CI.
- The manifest is built by `propose.mjs --write`; run it again after the config, the check script or the installed
  skills change.
