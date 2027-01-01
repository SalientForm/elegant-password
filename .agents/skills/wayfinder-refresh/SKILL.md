---
name: wayfinder-refresh
description: Use after a merge, or when asked to refresh, update or bring up to date the workspace as a whole, or when a check says "run wayfinder-refresh" — runs every area's check on the branch the merge went into, then only the skills whose checks found something, puts what they write in the repository's own files on a branch with a pull request, and pushes the workspace once it describes the merged commit. For one area alone, use that area's own skill.
---

# Wayfinder Refresh

Read `REPOSITORY.md` beside this file first, if it exists: it holds this repository's own rules for this skill, and they take precedence over the examples here. It keeps two things apart, each under its heading: `## Rules`, which hold until someone changes them, and `## Last run`, which each run writes again (what was chosen or left out, and why). A file without the headings gets them on the next run.

**GitHub first.** Before this skill writes or changes any file, run `wayfinder github` from the workspace folder's install: `pnpm --dir <folder> exec wayfinder github` at the repository's root, where `<folder>` is the workspace folder, which holds the config `wayfinder.config` names (in the kit's own repository `node bin/wayfinder.mjs github`; in a workspace the kit hosts, `node ../../bin/wayfinder.mjs github` from its folder). It checks that the GitHub CLI (gh) is installed, that `WAYFINDER_GH_USER` (in the environment, else the repository's `.env`) names the GitHub account this repository uses, that gh has a login for it, and that the account can read the repository. Which account a repository uses is never assumed. When the check fails, stop and show the user what it printed: ask them to fix it, or to say to skip it. Go on without it only when the user says to skip, and for this run only; a skip is never assumed, and never carried to another run. Read GitHub only through gh as that account (`GH_TOKEN="$(gh auth token --user <login>)" gh …`, the login the check printed; `ghRun` in the kit's `check/github.mjs` for a script), never with gh's default login, a token already in the environment, or another client.

## Overview

A pull request changes the repository and leaves the workspace alone. Once it is merged, the workspace is behind: it still describes the commit from before. This skill brings it up to date, by running the skills whose checks found something and no others. It writes no registry, review or document itself: the skill that owns each does.

`<folder>` is the workspace folder, `<skillsDir>` the skills directory, and `<branch>` the branch that pull requests are merged into: `main`, or `develop` where the repository keeps a separate release branch. `wayfinder …` below is `pnpm -C <folder> exec wayfinder …` (in the kit's own repository `node bin/wayfinder.mjs …`).

| The workspace is | Work in | What is shared, and how |
| --- | --- | --- |
| a repository of its own (`.gitmodules` names `<folder>`) | the main checkout, on `<branch>`; a worktree's folder is empty | the repository's own files first, by a pull request; then the folder's commits, pushed to the companion's `main` with no pull request |
| a plain folder of the repository (an install from before 0.9.0, or the kit's own) | a worktree on a branch of its own, made with `WAYFINDER_KEEP_WORKSPACE=1 git worktree add …`, then `pnpm -C <folder> install` (the kit's own: `pnpm install` and `pnpm build` at its root) | everything in one pull request |

It keeps no record of where it was. Each run asks the checks afresh, so one that stopped half way, to wait for a merge or for the user, is taken up again from step 1.

## 1. Start from what was merged

For a workspace in a repository of its own, in the main checkout:

```bash
git status --short --branch          # on <branch>, nothing of anybody's lying about
git -C <folder> status --short --branch   # the same for the folder, on main; or on no branch, as a new clone has it
git fetch
git -c submodule.recurse=false merge --ff-only --no-overwrite-ignore '@{upstream}'    # not `git pull`, which writes over a file git ignores; the folder stays as it is
git -C <folder> log --oneline HEAD --not --branches --remotes    # commits that no branch has: see below before you switch
git -C <folder> switch --no-overwrite-ignore main    # only from no branch: see below for any other
git -C <folder> fetch
git -C <folder> log --oneline main..origin/main                                             # what others pushed
git -C <folder> log --format='%h %an: %s [%(trailers:key=Wayfinder-Skill,separator=%x2C)]' origin/main..main    # what waits here
pnpm -C <folder> install --frozen-lockfile
```

- **An earlier refresh's pull request is still open** (its branch has `workspace-refresh` in its name, step 3): what it puts right is found again here, since `<branch>` lacks it. Do not do it twice. Merge it where step 4 lets you, or tell the user what waits for it, and end.
- **` M <folder>` in the first list** is not a change of anybody's: the pointer follows the companion later, by design.
- **Another branch, or changes that are not this skill's,** in either repository: stop, and tell the user what is in the way. They are someone's work: never stash them, commit them or switch away from them.
- **A commit in the folder that no branch has:** somebody made it on no branch, and a switch would leave it behind. Do not switch: tell the user, who says whether it goes along (`wayfinder push` pushes it from there) or gets a branch of its own.
- **`<branch>` is ahead of its remote:** the same. The workspace may only describe a commit that every clone can have.
- **Others pushed, and nothing waits here:** `wayfinder push` takes theirs in. It has nothing of its own to push then, and unlike `git pull` it stops before it writes over a file that git ignores. Where it says that the merge brought another install, run the install again before anything else: step 2 loads what the workspace needs.
- **Commits wait here:** one with a `Wayfinder-Skill:` line was written by a skill, in an earlier refresh or run by itself, and what `wayfinder push` itself commits is `Describe …` or `Merge the companion's main`. These are the workspace's own and go along in step 5, which also merges what others pushed; name them to the user in step 6. One without that line is someone's own work: ask the user before going on, since step 5 would push it.

For a plain folder: fetch, and make the worktree from `origin/<branch>`.

## 2. Ask which skills have something to do

```bash
wayfinder check --skills
```

It runs every area's check, prints what each found under the skill that answers for it, and ends with the skills to run, in order. It exits 1 while there is one.

| A line | Means |
| --- | --- |
| as it is | names a file that changed since the workspace was last pushed. It has to be put right: it stops the push. Where nothing says what changed, as in a plain folder, every finding is one of these |
| `also:` | names no file that changed. Look at what it says: where the merge caused it (a page now calls a route that no registry lists), put it right like the others. Where it is an older fault, leave it and tell the user, unless it is a small thing the same skill puts right on the way |
| `note:` | fails nothing, and does not start a skill. Settle what it says of that file: `unclaimed:` is a source file no feature names, which belongs to a feature there is or to one nobody described yet (`assess-features`); a stale `tracked` or a review of a file that is gone is `assess-audit`'s. A review is optional, so a document without one needs none. Where a skill's lines end with `and N more notes`, run its own check (`node <skillsDir>/<skill>/scripts/check-*.mjs`) and read them all: a new file may be among them |

**Features no check can see.** A feature built in files that another one already claims breaks nothing. Read the subjects of what was merged (`git log --oneline <commit>..HEAD`, `<commit>` from `<folder>/host.json`; in a plain folder, from the last commit that changed it, `git log -1 --format=%h -- <folder>`; where there is no `host.json` yet, from the install), and where one gives a user something new, or takes something away, have `assess-features` describe it. Where the repository keeps a register of UI gaps and the merge brought new UI, and its branch did not bring the register up to date itself, run `assess-ui-gaps` over what changed (`--find --since <commit>`).

Where there is nothing to run, nothing to settle and no feature to describe, go on with step 5.

## 3. Run those skills, and no others

In the order printed: each reads what the one before wrote. Follow the skill's own file, its Workflow and not its First run, and only as far as its findings go: this is no occasion for a review of every document or a new sweep. Where its last step runs the whole check of the workspace, leave that out: step 5 checks what changed, and the whole check is the user's to ask for. Then run `wayfinder check --skills` again. A skill can bring up something for the next (a new route in the mirror has to belong to a feature), so go on until no skill is named but for the older faults you leave. After three rounds that end with the same finding, stop and show it to the user.

In a plain folder everything goes on the worktree's branch. Otherwise, before the first change to a file of the repository's own (anything outside `<folder>`: a feature file, a README, the roadmap, a style register in `docs/`), make a branch in the main checkout: `git switch -c <name>`, by the repository's naming and with `workspace-refresh` in it, so that a later run knows it.

Commit as each skill says, with its own `Wayfinder-Skill: <skill>` line at the end: what is in `<folder>` there, on its `main`; the rest on the branch, by the files' names. Never `git commit -a` or `git add -A` there: that would take the folder's own unpushed commit into the pointer, which no other clone could fetch. Do not push the folder yet when there is a branch.

## 4. The repository's own files go first

Only where step 3 made a branch; otherwise go on with step 5.

1. `wayfinder pointer`, on the branch: it stages the workspace's last pushed commit, if the pointer is behind it. Commit that, with `Wayfinder-Skill: wayfinder-refresh` as a line of its own at the end of the message.
2. Push the branch and open a pull request as the repository does. Say in it that the workspace follows once it is merged. Where the repository squashes, end the description with the `Wayfinder-Skill:` lines of its commits, and see that the squash's message has them: About's Installed page reads them from there.
3. `git -c submodule.recurse=false switch --no-overwrite-ignore <branch>`: the main checkout never stays on this skill's branch. The folder keeps its commits, which wait there.
4. **Merge it only where the repository's rules, or the user, let you.** Otherwise tell the user what waits for the merge, and end here. What follows needs the merged commit, so when it is there, begin again at step 1.

## 5. Record, build, push

For a workspace in a repository of its own, on `<branch>`, with the pull request of step 4 merged and pulled:

```bash
node <skillsDir>/assess-workspace/scripts/propose.mjs --write      # About's manifest and its list of what was installed
wayfinder export                                                   # the same as markdown pages, in <folder>/generated/
git -C <folder> status --short                                     # commit what this run wrote, by the files' names
wayfinder push --refreshed
```

- The build comes at the end of every refresh, since the list takes in what the skills committed, and the exported pages after it, since almost any change of the code changes one: a test added, a file moved. Each writes nothing when nothing changed.
- `wayfinder push --refreshed` checks what changed, pushes to the companion's `main`, and writes the repository's commit in `host.json`. Run it even when no skill had anything to do: that is how the workspace comes to say that it describes this commit.
- **It stops at a finding:** put that right as in step 3.
- **It says that the merge brought another install:** nothing was checked or pushed yet. Run the install it names, and the same command again.
- **It names files that both sides changed:** nothing was pushed or merged, and the commits are safe. Which of the two holds is the user's to say. Show them the files; never settle one yourself, and never force.
- The pointer stays behind the companion until the next branch takes it along. That is a note, and no reason for a pull request of its own.

For a plain folder: build and export in the same way. Where nothing changed at all, take the worktree away and open no pull request. Otherwise commit, run the whole check (`pnpm -C <folder> check`; in the kit's own repository `pnpm workspace:check`), and open the pull request.

The whole check of a workspace in a repository of its own (`pnpm -C <folder> check`), with its app's tests, runs when the user asks for it.

## 6. Tell the user

In a few lines: the commit the workspace describes now; which skills ran, and what changed for a reader; a feature that was added or taken away; the pull request, and whether it waits; the older faults you left, each with the skill that puts it right; and anything only they can decide.

## Common Mistakes

| Mistake | Fix |
| --- | --- |
| Running every skill "to be sure" | Only those `check --skills` names. A whole review is something the user asks for |
| Writing an entry in a registry or a feature file from this skill | Its own skill has the format and the rules |
| Working in a worktree where the workspace is a repository of its own | Its folder is empty there, on purpose. Do not check the submodule out in one: use the main checkout |
| Pushing the folder while the pull request waits | The host first. Then push `--refreshed`, from the merged commit |
| `wayfinder push` without `--refreshed` at the end | The workspace goes on saying that it is behind |
| Leaving out what an `also:` line says, because the push goes through | The merge may have caused it: look before you leave it |
| Making a finding go away by deleting the entry | An entry goes only when what it describes is gone |
| `git commit -a` on the branch | It stages the pointer with a commit nobody else has. Name the files, and let `wayfinder pointer` stage the pointer |
| Switching the main checkout away from someone's work | Stop, and say what is in the way |
