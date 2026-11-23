# assess-workspace in Elegant Passwords

The first run's proposal (2026-11-23), before its settings were in the config:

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

- **Every collection as proposed**, written into `content` in `wayfinder/src/workspace.config.mts`.
- **No About prose of the repository's own** (`docs/workspace/` stays empty): the kit's defaults for the overview, the
  shell, the skills and each area were read on 2026-11-23 and say nothing untrue here. The API default describes an
  area this repository keeps as a placeholder, which its page states above the prose.
- **Skills directory and links are the defaults:** `.agents/skills` (Codex reads it) and `.claude/skills` (Claude
  Code), the two agents this repository's people use.
