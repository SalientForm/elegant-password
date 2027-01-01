---
name: assess-cli
description: Use when a repository's command line needs its pages written, reviewed or refreshed (one page per command, shown in the workspace's CLI area) — after a command, an option, a default or an exit code is added, changed or removed, when a package script starts to take arguments, or when the CLI area needs its date refreshed.
---

# Assess CLI

Read `REPOSITORY.md` beside this file first, if it exists: it holds this repository's own rules for this skill, and they take precedence over the examples here. It keeps two things apart, each under its heading: `## Rules`, which hold until someone changes them, and `## Last run`, which each run writes again (what was chosen or left out, and why). A file without the headings gets them on the next run.

**GitHub first.** Before this skill writes or changes any file, run `wayfinder github` from the workspace folder's install: `pnpm --dir <folder> exec wayfinder github` at the repository's root, where `<folder>` is the workspace folder, which holds the config `wayfinder.config` names (in the kit's own repository `node bin/wayfinder.mjs github`; in a workspace the kit hosts, `node ../../bin/wayfinder.mjs github` from its folder). It checks that the GitHub CLI (gh) is installed, that `WAYFINDER_GH_USER` (in the environment, else the repository's `.env`) names the GitHub account this repository uses, that gh has a login for it, and that the account can read the repository. Which account a repository uses is never assumed. When the check fails, stop and show the user what it printed: ask them to fix it, or to say to skip it. Go on without it only when the user says to skip, and for this run only; a skip is never assumed, and never carried to another run. Read GitHub only through gh as that account (`GH_TOKEN="$(gh auth token --user <login>)" gh …`, the login the check printed; `ghRun` in the kit's `check/github.mjs` for a script), never with gh's default login, a token already in the environment, or another client.

**Where it runs.** Where the workspace folder is checked out: the main checkout, and not a worktree, whose folder is empty. The folder is a repository of its own (an install from before 0.9.0 has it as a plain folder): commit what this run writes in it there, on its `main` branch, and push it with `pnpm -C <workspace folder> exec wayfinder push`. That checks the changed files first and forces nothing; where it names files that both sides changed, the user says which stands. What this run writes in the repository's own files goes on a branch of the repository, and `pnpm -C <workspace folder> exec wayfinder pointer`, run on that branch, takes the folder's new commit along. In both, commit it apart from other work, with `Wayfinder-Skill: assess-cli` as a line of its own at the end of the message: About's Installed page lists what each skill changed in the repository from those lines.

## Overview
The CLI area documents what people type: a page per command, with every option it takes, and a page or two about the command line as a whole. Whenever a repository has a command line that people use, the workspace has this area. The area is a Wayfinder module (`createCliArea`, `src/cli/` in the kit); everything this skill needs to know about the repository comes from the workspace config (the file the root `package.json` `wayfinder.config` names):

| Setting | Means |
| --- | --- |
| `product` | what the command line belongs to (Acme) |
| `areas.cli.directory` | one markdown file per page, `<order>-<slug>.md`, rendered at `/cli/<slug>`; the menu comes from the front matter (`title`, `order`, `summary`), and `command` names the command the page is about |
| `areas.cli.reviewedAt` | the area's reviewed date, an ISO date shown in its header; set only by this skill |

**The `cliHelp` hook** is what keeps the pages true. The hooks file (the root `package.json` `wayfinder.hooks`) exports `cliHelp(ctx)`, which returns `[{ command, help }]`: each command as a person types it, and the text of its own help. The check then fails on a command without a page, a page whose command is gone, an option that is not on its command's page, and an option on a page that the help does not have. Without the hook only the pages' form is checked, and a note says so.

```js
import { helpOf } from '@salientform/workspace-wayfinder/check/cli/help.mjs';

export function cliHelp() {
  const names = ['', 'sync', 'push']; // read them from the code or from the root command's help, where that can be done
  return names.map((name) => ({ command: `acme ${name}`.trim(), help: helpOf(['node', 'bin/acme.mjs', name]) }));
}
```

`helpOf(words, { ask, cwd, timeout })` runs the command with `--help` (or `ask`, such as `['help']`) from the repository's root, and throws where it fails or prints nothing. **Read a command's code before you put it in the hook:** one that does not know `--help` does its work instead, and the check would run it each time. For such a command return a text read from its code (`ctx.readRepo`), or have it learn `--help` where the user wants that. A command that runs from a build needs the build to be there: use its source where that runs (`node --import tsx src/cli.ts`). Where one help covers every command, cut it up, an entry per command.

## Which commands
Two shapes of command line get pages: a published `bin`, and scripts people run through `package.json` (`pnpm db:seed --count 20`). `propose.mjs` finds both: each `bin`, and each package script that runs a file which reads its arguments. It cannot find a command written in another language, or one that is started some other way: look for those (a `pyproject.toml`'s scripts, a Go or Rust binary, a Makefile people use), and in the README and the contributing guide for what people are told to type.

Many scripts only serve the build. Which commands are for people is the user's to say: show them the list, one line on what each does, with your own proposal, and ask. Record the answer in `REPOSITORY.md`, with what was left out and why, so the next run asks only about what is new. Without a user to ask, take each published `bin` and each script a README or guide tells a person to run, and record it as this skill's choice.

## On a placeholder area, or one left out
When `areas.cli` is `{ placeholder: { reason, toFill } }`, test first whether it can now be generated: whether there is a command that people type. If not, leave the placeholder, and make its reason true if what was looked for has changed. If so, replace it with `directory` and `reviewedAt`, write the pages, and rebuild the About manifest (`assess-workspace`'s `propose.mjs --write`): the app's wiring is the same for both forms, so nothing else changes.

When the config's `absentAreas` names the area, the repository has no command line. Test first whether that is still true. If it is, there is nothing to do: the check passes and prints the reason. If not, delete the entry from `absentAreas`, write `areas.cli`, run `pnpm -C <workspace folder> sync`, which puts the area in the app, rebuild the About manifest, and go on as above. The other way round, an area nobody could ever fill here, or whose last command is gone, moves to `absentAreas`, with the reason: delete its settings, its pages and the `cliHelp` hook, asking the user before deleting a page a person wrote, then run `pnpm -C <workspace folder> sync`, which takes the area out of the app, and rebuild the About manifest.

A config that names the area in neither place is from before the area existed: decide which of the three it is.

## First run
1. Run `node .agents/skills/assess-cli/scripts/propose.mjs`. It lists the commands it found and proposes `directory`. Settle with the user which are for people (above).
2. Write the `cliHelp` hook, in the hooks file. A repository without one gets `<workspace folder>/src/workspace.hooks.mjs`, and the root `package.json` names it (`"wayfinder": { "config": …, "hooks": "<workspace folder>/src/workspace.hooks.mjs" }`): without that line no check reads the file. Run `propose.mjs` again: it now lists a page to draft for each command (`draft: docs/cli/20-acme-sync.md — acme sync`, with its command).
3. Write the overview, `00-overview.md`, without `command`: how to install or start the command line, what every command has in common (where it runs, configuration, the environment variables it reads), and its exit codes. Then a page per command, as below. A page that is there already, or text a README has on a command, is brought to the format and its facts stay (`docs/formats.md`, "What an install keeps").
4. Set `directory` and `reviewedAt`, and see that a `content` collection covers the pages. Where the config named the area nowhere until now, or in `absentAreas`, run `pnpm -C <workspace folder> sync`, which puts it in the app: without that the pages are written and not shown. Rebuild the About manifest (`assess-workspace`'s `propose.mjs --write`), and record what this skill wrote: `pnpm --dir <workspace folder> exec wayfinder documents --wrote <file>…` (in the kit's own repository `node bin/wayfinder.mjs documents --wrote <file>…`), paths from the repository's root. Do so after every run that writes a page.

## A command's page
````markdown
---
title: acme sync
order: 20
summary: Brings the local folder up to date with the server.
command: acme sync
---

# acme sync

Brings the folder you are in up to date with the server. Files you changed stay as they are.

## Usage

```bash
acme sync [folder] [--dry-run] [--out <file>]
```

## Options

| Option | Default | What it does |
| --- | --- | --- |
| `[folder]` | the current folder | which folder to bring up to date |
| `-n`, `--dry-run` | off | says what would change, and changes nothing |
| `--out <file>` | none | also writes the list of changes to this file |

## Examples

```bash
acme sync --dry-run
```

## How it ends

0 when the folder is up to date; 1 when a file changed on both sides, which it names.
````

- **From the code, not from memory.** What it does, each default and each exit code is read from the command's source; where the help and the code disagree, the code is what happens, and the wrong help is worth telling the user.
- **For the person who types it.** Say what it changes and what it never touches, what it asks first, and what to do when it stops. How it works inside is the README's, why it exists is its feature file's; a page retells neither.
- **Every option, in code.** The check looks for each on the page: in a code span of its own (`` `--out <file>` ``), at the start of a line in a code block, or after the command. Another program's option is written with its command (`` `git push --force` ``), or the check takes it for one of this command's.
- A command that destroys or overwrites something says so in its first paragraph.
- `command` is the command as a person types it, and exactly as the hook returns it. A group that only lists its commands (`acme db`) needs an entry only if it takes options of its own.

## Workflow
1. `node .agents/skills/assess-cli/scripts/check-cli.mjs`, and fix every fatal line from the command's code: a missing option is documented, not just named; an option the help lacks is gone, renamed, or missing from the help, and the code says which.
2. Run `propose.mjs`: a command it lists that has no page and that `REPOSITORY.md` does not leave out is new. Ask about it, or take it as above.
3. For each command whose code changed since the reviewed date (`git log --since=<reviewedAt> -- <its files>`), read the page against the code: defaults, exit codes, what it changes. The check compares options only.
4. Try the examples where doing so changes nothing, and correct those that fail.
5. Set `areas.cli.reviewedAt` in the workspace config; run the script again, then the workspace's check (`pnpm -C <workspace folder> check`) and whichever of lint, typecheck and tests the repository has; then open the area on the workspace dev server (`/cli`) and click every menu item.

**Date rule:** The owning `reviewedAt` is the date the registry was actually last updated: a valid ISO date, not after today. It is not tied to git: set it on the day you make the change, and leave it alone when the change is committed, rebased or merged on a later day. Only the owning skill writes it.

## Common Mistakes
| Mistake | Fix |
|---|---|
| Documenting every package script | Only what people type; the user says which |
| Putting a command in the hook without reading how it takes `--help` | A script that ignores its arguments does its work: a seed seeds, a deploy deploys |
| Pasting the help as the page | The help is the check's side; the page says what the reader has to know |
| Leaving the hook out because the pages are right today | They stay right only while something compares them |
| Editing dates by hand elsewhere | Only `areas.cli.reviewedAt` moves, only from this skill |
| Putting a page in a subdirectory | Pages are the directory's direct `*.md` files; a file below it is not rendered |
| Adding, renaming or removing a registry or setting without telling About | Run `assess-workspace`, whose `propose.mjs --write` rebuilds the About manifest from the config |
