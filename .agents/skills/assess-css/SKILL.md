---
name: assess-css
description: Use when asked to assess, review or refresh how a repository's CSS and HTML user interface measure against the CSS standard (tokens, dark mode, cascade layers, component CSS, Tailwind, lint, screenshot tests), or to fill or refresh the Style section of the workspace's Prescriptions area — after styling, theming, a stylesheet, a component's CSS or the Tailwind setup changes, or when the Style register needs its date refreshed.
---

# Assess CSS

Read `REPOSITORY.md` beside this file first, if it exists: it holds this repository's own rules for this skill, and they take precedence over the examples here. It keeps two things apart, each under its heading: `## Rules`, which hold until someone changes them, and `## Last run`, which each run writes again (what was chosen or left out, and why). A file without the headings gets them on the next run.

**GitHub first.** Before this skill writes or changes any file, run `wayfinder github` from the workspace folder's install: `pnpm --dir <folder> exec wayfinder github` at the repository's root, where `<folder>` is the workspace folder, which holds the config `wayfinder.config` names (in the kit's own repository `node bin/wayfinder.mjs github`; in a workspace the kit hosts, `node ../../bin/wayfinder.mjs github` from its folder). It checks that the GitHub CLI (gh) is installed, that `WAYFINDER_GH_USER` (in the environment, else the repository's `.env`) names the GitHub account this repository uses, that gh has a login for it, and that the account can read the repository. Which account a repository uses is never assumed. When the check fails, stop and show the user what it printed: ask them to fix it, or to say to skip it. Go on without it only when the user says to skip, and for this run only; a skip is never assumed, and never carried to another run. Read GitHub only through gh as that account (`GH_TOKEN="$(gh auth token --user <login>)" gh …`, the login the check printed; `ghRun` in the kit's `check/github.mjs` for a script), never with gh's default login, a token already in the environment, or another client.

**Where it runs.** Where the workspace folder is checked out: the main checkout, and not a worktree, whose folder is empty. The folder is a repository of its own (an install from before 0.9.0 has it as a plain folder): commit what this run writes in it there, on its `main` branch, and push it with `pnpm -C <workspace folder> exec wayfinder push`. That checks the changed files first and forces nothing; where it names files that both sides changed, the user says which stands. What this run writes in the repository's own files goes on a branch of the repository, and `pnpm -C <workspace folder> exec wayfinder pointer`, run on that branch, takes the folder's new commit along. In both, commit it apart from other work, with `Wayfinder-Skill: assess-css` as a line of its own at the end of the message: About's Installed page lists what each skill changed in the repository from those lines.

## Overview
This skill measures the repository's HTML user interface against the CSS standard, `standard.md` beside this file: 22 rules, `CSS-1` to `CSS-22`, each saying what it applies to and what to look for. It works in any stack that renders HTML (React, Angular, Vue, Svelte, web components, server templates, plain HTML), with or without Tailwind, a component library or a kit of components. What it finds goes in one markdown register, which the workspace shows in the Prescriptions area, under Style (`createPrescriptionsArea`, `src/prescriptions/` in the kit).

**A prescription is advice.** Nothing fails because the repository departs from the standard: the check reads only the register's format, never the code. Write each finding as what to change and why, for the repository's people to take or leave. A departure the repository has decided is recorded as `decided` (Decisions, below), not prescribed again. This skill judges CSS and the markup that carries it only; other kinds of advice are other skills', and are never written here.

Everything this skill needs to know about the repository comes from the workspace config (the file the root `package.json` `wayfinder.config` names); `REPOSITORY.md` gives this repository's values:

| Setting | Means |
| --- | --- |
| `areas.prescriptions.style.register` | the register, `docs/prescriptions/style.md` unless the repository keeps its docs elsewhere |
| `areas.prescriptions.style.reviewedAt` | the Style section's reviewed date, an ISO date; set only by this skill |

The register's format is the kit's `docs/formats.md`, "The style register".

## On a placeholder
When `areas.prescriptions.style` is `{ placeholder: { reason, toFill } }`, the repository has not been assessed. The onboarding leaves it so when the user says not to assess style, or when the repository has no HTML user interface. Assess it only when the user asks. Then replace the placeholder with `register` and `reviewedAt` and follow the First run. A repository with no HTML user interface keeps the placeholder, its reason saying so. The check passes on a placeholder and prints it after its OK line.

## First run
1. Run `node .agents/skills/assess-css/scripts/propose.mjs`. It prints the stacks that render the UI (`Stacks`), the folders that hold it (`Scans`) and the prefix its tokens and classes share, if any (`Prefix`, else `none`): candidates, which you confirm by reading.
2. Write the register's header with them, `Conforms:` and `Not applicable:` empty, and the intro (below). Set `register` and `reviewedAt` in the config, and add the register to a content collection (`content.prescriptions: ['docs/prescriptions/style.md']`): the workspace reads it from there.
3. Follow the Workflow from step 2.

## Workflow
1. `node .agents/skills/assess-css/scripts/check-css.mjs` (`runCheck('prescriptions')` over the kit's `check/run.mjs`; the rules are the kit's `check/style-register.mjs`, which shares its reader with the workspace): fix every fatal line.
2. `node .agents/skills/assess-css/scripts/propose.mjs`: for each rule, the signals it found and the files to read first, and the files of a kind it could not read. It never writes a finding (a signal is a place to look, not a fault). After styling work, start from that branch's diff.
3. **Decisions.** Before judging, read what the repository has decided about its styling: decision tables in its specs and plans, ADRs, its agent instructions (`AGENTS.md`, `CLAUDE.md`) and its architecture document. A rule the repository has decided against is `decided`, with `Decision:` naming the file and the decision's id or heading. When the repository keeps a decisions log, read that instead.
4. **Read, rule by rule,** in the standard's order: the entry stylesheets and their imports, the token definitions, the theme code and the HTML entry pages, the component styles and the markup that uses them, the Tailwind entry and the lint, test and CI configs. For each rule decide one of:
   - **conforms**: its id goes in `Conforms`;
   - **not applicable**: in `Not applicable`, with why in brackets (`CSS-15 (no library others use)`). "Applies to" in the standard says when;
   - **found against**: one finding per distinct problem, each with `Where` (the files, and what in each) and a `Prescription` (the change, in a sentence, in the repository's own terms).
5. **Reconcile** with the register: keep each finding's id, update a finding rather than add a second, delete one that is fixed and move its rule to `Conforms`. A finding the repository has planned is `planned`, its text saying where.
6. Bump `reviewedAt` in the config and `Reviewed:` in the register to today (the check fails while they differ); re-run the check; rebuild the About manifest (`node .agents/skills/assess-workspace/scripts/propose.mjs --write`: its row for the register counts the findings and carries the date); run the workspace's check script (`areas.about.checkScript`, default `workspace:check`); then open `/prescriptions/style` on the workspace dev server and read the page.

**The intro** says what was read (the stacks and folders), that every finding is advice to take or leave, and that `standard.md` is the measure. Keep it to three sentences.

**A finding's text**, under its fields: what is the case, why it matters in this repository, and what the change would touch (the pages to screenshot first, under CSS-22). Never a rule restated.

**Date rule:** The owning `reviewedAt` is the date the register was actually last updated: a valid ISO date, not after today. It is not tied to git: set it on the day you make the change, and leave it alone when the change is committed, rebased or merged on a later day. Only this skill writes it.

## Common Mistakes
| Mistake | Fix |
|---|---|
| Treating a signal as a finding | Read the file: a hex colour in the tokens file is CSS-2 working, not a fault |
| Prescribing what the repository decided | Mark it `decided` and cite the decision |
| A finding's file that is gone | `Where`, `Scans` and `Decision` paths must exist (a line suffix, `:12` or `#L12`, is allowed); the check names each |
| A rule left out | Every rule is in `Conforms`, `Not applicable` or a finding's `Rule`; the check fails otherwise |
| A rule both conforming and found against | Choose: one finding means it does not conform |
| Changing the repository's code | This skill writes the register and the config only; the changes are the repository's to make |
| Advice on something other than CSS and its markup | Leave it out: it belongs to another skill |
| Editing `standard.md` to match the repository | The standard is the kit's; a departure is a decision of the repository |
