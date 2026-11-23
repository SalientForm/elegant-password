# assess-workspace in Elegant Passwords

The first run's proposal (2026-11-23), before its collections were in the config:

```text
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

would write: wayfinder/src/about-manifest.ts — the About manifest (rebuilt) (run with --write)
```

## What was judged

- **The collections** are written as proposed: the route mirror and the feature audit moved from `sources`, where the
  onboarding had put them, to `features` and `audit`.
- **No About prose of the repository's own** (`docs/workspace/` is empty): each kit default (`overview`, `shell`,
  `skills` and every area's) was read against this repository, and none says anything untrue for it that a file here
  would fix.
- **Rebuild the manifest** (`propose.mjs --write`) after any change to the config, the check script or the installed
  skills.
