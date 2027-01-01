---
name: assess-platform-docs
description: Use when asked to review or refresh the non-technical Platform Docs (the markdown pages under the configured Platform Docs directory) shown in the workspace — after a page, feature, or navigation item is added, removed, or renamed in the product, or when the Platform Docs area needs its date refreshed.
---

# Assess Platform Docs

Read `REPOSITORY.md` beside this file first, if it exists: it holds this repository's own rules for this skill, and they take precedence over the examples here. It keeps two things apart, each under its heading: `## Rules`, which hold until someone changes them, and `## Last run`, which each run writes again (what was chosen or left out, and why). A file without the headings gets them on the next run.

**GitHub first.** Before this skill writes or changes any file, run `wayfinder github` from the workspace folder's install: `pnpm --dir <folder> exec wayfinder github` at the repository's root, where `<folder>` is the workspace folder, which holds the config `wayfinder.config` names (in the kit's own repository `node bin/wayfinder.mjs github`; in a workspace the kit hosts, `node ../../bin/wayfinder.mjs github` from its folder). It checks that the GitHub CLI (gh) is installed, that `WAYFINDER_GH_USER` (in the environment, else the repository's `.env`) names the GitHub account this repository uses, that gh has a login for it, and that the account can read the repository. Which account a repository uses is never assumed. When the check fails, stop and show the user what it printed: ask them to fix it, or to say to skip it. Go on without it only when the user says to skip, and for this run only; a skip is never assumed, and never carried to another run. Read GitHub only through gh as that account (`GH_TOKEN="$(gh auth token --user <login>)" gh …`, the login the check printed; `ghRun` in the kit's `check/github.mjs` for a script), never with gh's default login, a token already in the environment, or another client.

**Where it runs.** Where the workspace folder is checked out: the main checkout, and not a worktree, whose folder is empty. The folder is a repository of its own (an install from before 0.9.0 has it as a plain folder): commit what this run writes in it there, on its `main` branch, and push it with `pnpm -C <workspace folder> exec wayfinder push`. That checks the changed files first and forces nothing; where it names files that both sides changed, the user says which stands. What this run writes in the repository's own files goes on a branch of the repository, and `pnpm -C <workspace folder> exec wayfinder pointer`, run on that branch, takes the folder's new commit along. In both, commit it apart from other work, with `Wayfinder-Skill: assess-platform-docs` as a line of its own at the end of the message: About's Installed page lists what each skill changed in the repository from those lines.

## Overview
The Platform Docs pages describe the product for non-engineers: what it is, how to use it, what exists today. The area is a Wayfinder module (`createPlatformDocsArea`, `src/platform-docs/` in the kit); everything this skill needs to know about the repository comes from the workspace config (the file the root `package.json` `wayfinder.config` names); `REPOSITORY.md` gives this repository's values:

| Setting | Means |
| --- | --- |
| `product` | the product the pages describe (Acme) |
| `areas['platform-docs'].directory` | one markdown file per page, `<order>-<slug>.md`, rendered at `/platform-docs/<slug>`; the menu comes from front-matter (`title`, `order`, `summary`) |
| `areas['platform-docs'].reviewedAt` | the area's reviewed date, an ISO date shown in its header; set only by this skill |

The hooks file (the root `package.json` `wayfinder.hooks`) may export `navLabels(ctx)`, returning the product's navigation labels; the check reports the ones no page mentions. Without it nothing is reported.

## On a placeholder area, or one left out
When `areas['platform-docs']` is `{ placeholder: { reason, toFill } }` (the onboarding writes one where the repository could fill the area and has not; `docs/formats.md`, "The document set", Placeholders), test first whether it can now be generated: whether there are plain-language pages about the product, or the user has asked for them. If not, leave the placeholder, and make its reason true if what was looked for has changed. If so, replace the placeholder with `directory` and `reviewedAt`, and write or check the pages as the Workflow below says, then rebuild the About manifest (`assess-workspace`'s `propose.mjs --write`): the app's wiring is the same for both forms, so nothing else changes. The First run below says how. The check passes on a placeholder area and prints it after its OK line.

When the config's `absentAreas` names the area, the repository has no use for it, and the workspace does not show it. Test first whether the reason is still true: whether readers who are not engineers now use the product, or the user has asked for pages. If it is, there is nothing to do: the check passes and prints the reason. If not, delete the entry from `absentAreas`, write `areas['platform-docs']`, a placeholder until there is a page, run `pnpm -C <workspace folder> sync`, which puts the area back in the app, rebuild the About manifest, and go on as above. The other way round, a placeholder nobody could ever fill here moves to `absentAreas`, with the reason. Where the area was generated and what it showed is gone, first delete what only it used: its settings, and its pages, unless something else reads them, and a `navLabels` hook. Ask the user before deleting a page or a feature file a person wrote. Then run `pnpm -C <workspace folder> sync`, which takes the area out of the app, and rebuild the About manifest.

## First run
On a repository whose Platform Docs area is new (the onboarding's first runs, `wayfinder-onboard` §4, or a placeholder this skill can now fill), the pages are written in two parts. A page that is there already is updated in place: a section as an earlier run of this skill wrote it (`documents.json` in the workspace folder lists those) is written afresh, and every other is a person's, whose facts stay (`docs/formats.md`, "What an install keeps"). A page whose subject the product no longer has is moved to `docs/to-review/<its path>` where a person wrote any of it, and deleted otherwise.

**Settings.** Run `node .agents/skills/assess-platform-docs/scripts/propose.mjs`. It proposes `directory`: `docs/platform` where it has a page already in the format, else the directory holding the most of them (`<order>-<slug>.md`, with `title`, `order` and `summary` in their front matter). Without one, the area is generated when the product has navigation to describe (pages or screens a reader moves between): an area is filled where the repository can fill it, so the first run drafts a page per navigation item, each opening with the draft placeholder until a person has read it. A repository with no product UI keeps the placeholder, its reason true, or leaves the area out where only engineers use it (above). Set `directory` (`docs/platform` unless the repository keeps its docs elsewhere) and `reviewedAt`, replacing the placeholder, and record why in this skill's `REPOSITORY.md`.

**Pages.** With the hooks file's `navLabels` hook (the product's navigation labels), `propose.mjs` lists a page to draft for each label no page mentions, with its file name (`draft: docs/platform/30-orders.md — Orders`): a candidate, not an order. A label for a tab or panel inside another page becomes a section of that page instead (Workflow step 1), and its file is not written. Write each from the product's own text (its labels, headings, empty states and help text), in the Workflow's voice, never from invention. Each drafted page opens, under its front matter, with the draft placeholder until a person has read it:

```markdown
> **Not generated yet.** This page was drafted by assess-platform-docs from the product's own text and has not been read by a person.
> **To fill:** Read it against the product, correct what is wrong, then delete these two lines.
```

The check prints each such placeholder after its OK line, and About's Placeholders page lists it under the area, linked to the page; `--strict` fails on it. Whoever reads the page against the product deletes the two lines. Then record what this skill wrote: `pnpm --dir <workspace folder> exec wayfinder documents --wrote <file>…` (in the kit's own repository `node bin/wayfinder.mjs documents --wrote <file>…`), paths from the repository's root. Do so after every run that writes a page, and commit the pages people changed before a run starts.

## Workflow
1. `node .agents/skills/assess-platform-docs/scripts/check-platform-docs.mjs` (`runCheck('platform-docs')` over the kit's `check/run.mjs`; the rules are the kit's `check/platform-docs.mjs`, which shares its page builder with the workspace) — fix every fatal line. An `unmentioned:` line names a navigation label no page mentions; cover it or say why not. A label needs a mention, not a page of its own: a tab inside a page is covered by a section of that page.
2. Read the product surface: its routes, its navigation (sidebar, top bar), its entry and selection pages, and the public entry of each feature library: the router and navigation files the hooks file's `productRoutes` and `navLabels` hooks read, where it has them (`REPOSITORY.md` may name more).
3. For each page, check every claim against the surface: page names, sidebar labels, what opens automatically, which tabs have content, what is demonstration data. Fix wording; add a page when a new feature area appears; remove a page only when its feature is gone.
4. Update the what's-available page first, if there is one — it is the summary readers trust.
5. Voice: how to use it, step by step: plain language, no code, no file paths, no component names. Write for the product's users (`REPOSITORY.md` may name who they are). This is one of three voices (the kit's `docs/formats.md`, "The document set", Each document in its own voice): why a feature exists and what the user wants from it is its feature file's, and how it works inside is the README's, and a page retells neither.
6. Bump `areas['platform-docs'].reviewedAt` in the workspace config; re-run the script; run the workspace's check (`pnpm -C <workspace folder> check`) and whichever of lint, typecheck and tests the repository has (its root `package.json` scripts; a `REPOSITORY.md` beside this skill may add others) (the workspace loads every page at start-up and fails on a front-matter problem); then open the area on the workspace dev server (`/platform-docs`) and click every menu item.

**Date rule:** The owning `reviewedAt` is the date the registry was actually last updated: a valid ISO date, not after today. It is not tied to git: set it on the day you make the change, and leave it alone when the change is committed, rebased or merged on a later day. Only the owning skill writes it.

## Common Mistakes
| Mistake | Fix |
|---|---|
| Describing planned features as available | Say "planned" and point at the spec on the what's-available page |
| Technical vocabulary | Rewrite for the reader |
| Forgetting front-matter | `title`, numeric `order`, `summary` are required; the workspace will not load without them |
| An unquoted `summary` with `: ` or `#` in it | The front matter is YAML: quote the value (`summary: 'Modes: what each changes'`), or the page fails to load |
| Editing dates by hand elsewhere | Only `areas['platform-docs'].reviewedAt` moves, only from this skill |
| Putting a page in a subdirectory | Pages are the directory's direct `*.md` files; a file below it is not rendered |
| Adding, renaming or removing a registry or setting without telling About | Run `assess-workspace`, whose `propose.mjs --write` rebuilds the About manifest from the config |
