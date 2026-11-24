# assess-workspace in Elegant Passwords

The first run's proposal (2026-11-23), before `--write` and before its settings were in the config:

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

## What was judged, and why

- **Every proposed collection was taken** into `content` (`wayfinder/src/workspace.config.mts`).
- **No About prose of the repository's own**: the kit's defaults (`overview`, `shell`, `skills` and each area's) were
  read against this workspace and say nothing untrue for it, so `docs/workspace/` has no file.
- **The skills directory and links are the defaults** (`.agents/skills`, linked from `.claude/skills`): the people
  here use Claude Code, which reads `.claude/skills`, and Codex, which reads `.agents/skills`.
- **The manifest's date** is the build's: it writes the UTC date, which on the evening of the run (EST) was a day
  after the local one.

## This repository's practice

- Rebuild the manifest (`propose.mjs --write`) after any change to the config, the check script or the installed
  skills, then run `pnpm workspace:check`, `pnpm workspace:typecheck` and `pnpm workspace:build`.
