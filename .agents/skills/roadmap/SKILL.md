---
name: roadmap
description: 'Use when asked to change or read the repository''s roadmap (ROADMAP.md) or its log of closed work (COMPLETED.md): add, reorder, start, ship, move or drop a phase or a milestone, say what comes next or what was done — "add a phase", "what is next on the roadmap", "ACME-M2.4 shipped", "drop M3", "when did we do that".'
---

# Roadmap

`ROADMAP.md` says what gets built next, and in what order. `COMPLETED.md`, the log, says what is no longer open. Both are markdown that people and agents edit by hand; `scripts/check-process.mjs`, beside this file, says whether they hold together. It needs Node and git, nothing else.

**Where things are.** `node <this skill>/scripts/check-process.mjs --paths` prints where this repository keeps its roadmap, TODO list, log, architecture document, specs and plans (`docs/` without other settings). `ROADMAP.md`, `TODO.md`, `COMPLETED.md` and `ARCHITECTURE.md` below mean those files. The repository's own rules, in `AGENTS.md` or `CLAUDE.md`, win over this file.

**What goes where.** A milestone is an outcome that takes several phases. A phase needs a decision or a document that decides it. An idea, a small task or a bug is a TODO entry (`todo`), with a spec and a plan of its own where it needs them. The spec and the plan themselves are `spec-and-plan`'s. With no roadmap yet, `document-repo` writes the first one.

## Format

```markdown
# Roadmap

Reviewed: 2026-11-18
Prefix: ACME
Kinds: feature, infrastructure, migration, bug

The order is a forecast, not a commitment.

## Sequence

1. ACME-M-2-g2v6tnk-k7q4mzt

## ACME-M-g2v6tnk. API rebuild

Every client reads one API.

### ACME-M-2-g2v6tnk-k7q4mzt Release versioning

- **Kind:** migration
- **Area:** app
- **Added:** 2026-01-02
- **Goal:** Each release says which versions of the API it serves.
- **Not in scope:** Removing the old version.
- **Blocked by:** ACME-M-1-g2v6tnk-w5h9xpc, a condition in words

Notes on the order, or a caveat; optional.
```

And the log, whose rows are in the order they were written:

```markdown
# Completed

Reviewed: 2026-11-18

Every item that is no longer open, a row each.

| ID | Title | Outcome | Date | Reference | Note |
| --- | --- | --- | --- | --- | --- |
| ACME-M-1-g2v6tnk-w5h9xpc | Framework swap | completed | 2026-01-01 | | |
```

- **The header** is the paragraph of the `Reviewed:` line. `Reviewed:` is the day the file last changed. `Prefix:` starts every id, and `TODO.md` has the same one. `Kinds:` lists what the `Kind` of a phase or a TODO may be; add a kind there on purpose, never to make a phase pass.
- **A milestone** is one outcome, told in one paragraph. **A phase** is a step towards it that can ship on its own. Every open milestone has at least one open phase.
- **An id is made by the script:** `node <this skill>/scripts/check-process.mjs --new-id milestone`, or `--new-id phase <milestone id>`, prints a new one. A milestone is `<P>-M-<guid>`; a phase is `<P>-M-<n>-<milestone's guid>-<its own guid>`. Never make one up or copy one. The last guid is the phase; its number and its milestone are a label that `--renumber` may change.
- **An id from before** (`<P>-M2`, `<P>-M2.4`) is kept for life. A milestone that has one has a line `Guid: <guid>` under its heading, which the ids of its new phases carry.
- **An id says nothing on its own,** so show the title beside it, and write it whole everywhere. Someone may ask for a phase by its title or the first characters of its own guid; when two match, ask which.
- **The fields** stand in this order: `Kind`, `Area` (one of the TODO list's `Areas:`), `Feature` (a feature's id, where there is a feature catalogue), `Added` (the day it was written down), `Goal`, `Not in scope`, `Blocked by`, `Spec`, `Plan`. `Kind`, `Area` and `Goal` are required; a field with nothing to say is left out. Write `Added` on every new phase: today, or the TODO entry's own where it was one.
- **`Blocked by`** lists what must be done first: ids, or a condition in words, separated by commas. A completed item stops blocking, a promoted one passes the block to what it became, and a dropped one blocks until somebody decides.
- **A question only a person can settle** is marked in the phase's notes, or in the milestone's paragraph: `**Open question:** <the question>`. A workspace lists it on its page Needs a human. The answer goes beside it, and the word "Open" out of the mark. A phase that waits for the answer says so in its `Blocked by`.
- **No state is written.** A phase is specified once its spec is `approved`, planned once its plan is, and blocked while something it is `Blocked by` is not completed. It names one spec and one plan at a time; one document that holds both is named in both.
- **Sequence** lists every open phase once, in the likely order: what it is blocked by first, then what matters most.
- **A roadmap with nothing planned** has this under Sequence, and no milestone; the first phase replaces it:

```markdown
> **Not generated yet.** No planned work was found in this repository: no open spec or plan, and no list of planned work.
> **To fill:** write a spec for the next piece of work; its phase replaces this placeholder.
```

## Operations

| Request | Do |
| --- | --- |
| **What is next** | Read Sequence and the phases; answer with id, title, state, and what blocks it. Do not edit. |
| **What was done** | Read the log; answer with title, outcome and day. |
| **Add a phase** | Make its id, and its milestone's where that is new. Write its section and put it in Sequence. If it was a TODO entry, the user has agreed to promote it: the entry closes as `promoted`, its reference the new id. |
| **A spec or plan was written** | Name it in the phase. |
| **Start** | Its plan is committed first (`spec-and-plan`). Nothing is written here. |
| **Ship** | The section below. |
| **Reorder** | Move the ids in Sequence; nothing is renumbered. |
| **Move or renumber a phase** | Put its section under the milestone it goes to, then `--renumber <phase id> --write`: it changes the label everywhere it is named. `--to <n>` gives it that number. An id from before does not change: a phase that has one closes as `promoted`, to a new phase in the other milestone. |
| **Drop** | First settle every item whose `Blocked by` names it. Close it as below, `dropped`, its note saying who decided and why, and close its spec and plan (`superseded`). Delete its Planned migrations bullet and its `planned` stack rows in `ARCHITECTURE.md`. |

## When a phase ships

All of it in the branch that ships the phase, in one commit where it can be, so the merge closes it:

1. Delete the phase's section and its line in Sequence. When it was the last open phase of all, put the placeholder of "Format" under Sequence.
2. Add its row at the end of the log: id, title, `completed`, today, and its spec and plan under Reference. `Note` only where the title is not enough.
3. When it was its milestone's last open phase, the milestone's heading and paragraph go, and it gets a row of its own. For a milestone with an id from before, the row's note ends in its `Guid: <guid>`.
4. In `ARCHITECTURE.md`, delete its Planned migrations bullet and turn its stack rows `current` (`document-repo` has the rules).
5. Set its spec and plan to `implemented`, with evidence (`spec-and-plan`). A spec that covers later phases stays open while one of them names it.
6. Where the repository's workspace is a submodule (`.gitmodules` names its folder), run `node <this skill>/scripts/check-process.mjs --pointer`: it stages the commit that the workspace's own repository has pushed, so this branch takes it along. It needs no workspace in this checkout, and says so where there is nothing to move. Where that repository cannot be read, go on without it.

**Two branches that both add a row to the log conflict there.** Keep both rows, unless they are for the same item: then one stays, `completed` where its work was merged.

**Merging.** Unless the repository says otherwise: the user tries the phase first, unless its plan names an exception and why. Then it is merged on the host by a pull request whose CI is green, as a merge commit, not a squash. The branch it goes into is `main`, or `develop` where the repository keeps a separate release branch.

## Finish

1. Set `Reviewed:` to today, in each file that changed.
2. Run `node <this skill>/scripts/check-process.mjs` and fix every line it prints until it says OK. A `note:` is not a failure. **When git stops the commit or the merge,** as the hooks of Workspace Wayfinder do, the `todo` skill says what to do ("After any change").
3. Commit what this skill wrote apart from other work, with `Wayfinder-Skill: roadmap` as a line of its own at the end of the message: where the repository runs Workspace Wayfinder, its Installed page lists the change from that.
4. Where the repository runs Workspace Wayfinder, its pages are brought up to date after the merge, with its `wayfinder-refresh` skill. Nothing here waits for that, and a worktree may leave the workspace out.

## Common mistakes

| Mistake | Fix |
| --- | --- |
| Putting a wish on the roadmap | A phase needs a decision; a wish is a TODO entry |
| Making up an id, or counting on from the last one | `--new-id` |
| A finished phase left open, or deleted without a row | Every step of "When a phase ships", in the same branch |
| Resolving a conflict in the log by keeping one side | Keep both rows |
| Goal or order written in `ARCHITECTURE.md` | There, a bullet names the phase; the detail is here |
| Writing `Status:` on a phase | Its spec, its plan and `Blocked by` say it |
| The check says the roadmap is from before 0.8.0 | `document-repo`, "Moving older lists" |
