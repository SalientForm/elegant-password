---
name: spec-and-plan
description: 'Use when writing, naming, updating, executing or closing a spec or a plan in the repository (docs/specs, docs/plans) — "write a spec for TODO 5", "plan ACME-M2.4", "start on this plan", "the plan is built" — for its front matter, its state, its Item line and its evidence.'
---

# Specs and plans

A **spec** says what is to be built and why, and records what was decided. A **plan** says how, as tasks that can be ticked. Both are markdown files that carry their own state, and stay where they are once built. `scripts/check-process.mjs`, beside this file, checks them with Node and git, nothing else.

**Where things are.** `node <this skill>/scripts/check-process.mjs --paths` prints where this repository keeps its specs, plans, roadmap, TODO list and log (`docs/specs` and `docs/plans` without other settings). The repository's own rules, in `AGENTS.md` or `CLAUDE.md`, win over this file.

## Format

A spec:

```markdown
---
state: draft
summary: >
  One paragraph: what the document decides.
---

# Release Versioning Design

**Item:** ACME-M-2-g2v6tnk-k7q4mzt
```

Its plan:

```markdown
---
state: draft
summary: >
  One paragraph: what the plan delivers.
spec: docs/specs/2026-10-21-release-versioning-design.md
---

# Release Versioning Plan

**Item:** ACME-M-2-g2v6tnk-k7q4mzt

**Goal:** what is true when it is done.

## Tasks

- [ ] **1. The first step.** What it changes, and the test that fails before it.
```

| Key | Holds |
| --- | --- |
| `state` | below; required |
| `summary` | one paragraph; required |
| `spec` | on a plan, the path of its spec |
| `evidence` | when `implemented`: the pull request or commit, the day, and what proves it; not a branch, which is gone after the merge |
| `followUps` | a list of what the document leaves for later |

| State | Means |
| --- | --- |
| `draft` | being written |
| `under-review` | waiting for the user's word |
| `approved` | the user has settled it, and it is not built yet |
| `implemented` | built; the branch that ships it says so |
| `superseded` | another document replaced it; its text says which |
| `conflicting` | a later decision says otherwise; its text says which |

- **File names,** for new files: `<yyyy-mm-dd>-<slug>-design.md` for a spec, `<yyyy-mm-dd>-<slug>-plan.md` for a plan.
- **One `**Item:**` line** before the first `## ` heading: the id of the phase or the TODO the document serves. That item names the document too, as its `Spec` or `Plan`. A plan carries its spec's id, or another phase of the same milestone when the spec covers several. The id stays when the work is done. A document from before says `**Milestone:**` there, and is left as it is. A repository without a roadmap and a TODO list has no ids to name: leave the line out, or write the lists first (`document-repo`).
- **The item's state comes from these documents:** it is specified once its spec is `approved`, and planned once its plan is. What has to be done first is the item's `Blocked by`, never a document's.
- **A question left open** is marked where it stands: `**Open question:** <the question>`, with what holds until it is answered. A workspace lists each on its page Needs a human. Once a person answers, take the word "Open" out of the mark and write the answer beside it: `**Question:** … **Answered** (the owner, 2026-01-04): yes.` Never answer one in their place.
- **One of each.** An item has one open spec and one open plan. When a second is written, the first is `superseded`.
- **YAML:** quote a value that holds `: `, a leading `#`, or a brace or bracket (`'…'`), or write it as a block (`>`).

## Which documents an item needs

A spec says **what** to build: scope, decisions, expected behaviour, and how one knows it is right. A plan says **how**: the steps, their order, and how the result is checked. A plan keeps to its spec's decisions.

| Path | When |
| --- | --- |
| no document | small, well-understood work: the entry says enough |
| a plan | the requirements are clear, how to build it is not |
| one spec that includes its plan | one document can hold both. Its item names it as `Spec` and as `Plan` |
| a spec, then a plan | larger or more complex work |

## Operations

| Request | Do |
| --- | --- |
| **Write a spec** | Settle the open questions with the user first. Its item is a phase or a TODO; make one where there is none (`roadmap`, `todo`). Write it, and name it in the item. |
| **Approve** | When the user settles it: `approved`. Ask each open question it still holds first. Never on your own word, unless they gave you that. |
| **Write a plan** | From an approved spec, or from the item alone. Say what is out of scope, which tests come first, and how it is tried. Name it in the item. |
| **Execute a plan** | The rule below. Tick each task in the commit that builds it. |
| **Close** | In the branch that ships it: `implemented` with `evidence` on the plan, and on its spec unless an open phase still names that. Then close the item: "When a phase ships" in `roadmap`, "Closing an entry" in `todo`. |
| **Replace** | `superseded` or `conflicting`, with a line in the text naming the document that wins. |

**A plan that is not committed cannot be executed.** Before starting work on a plan, or on a spec that includes one, check that it is in a commit of the branch you will work on and has no uncommitted changes: `git log -1 --oneline -- <plan>` names a commit, and `git status --porcelain -- <plan>` prints nothing. Otherwise say so and stop: commit it first if the user has asked for commits, or ask them. When the plan changes during the work, commit the change before building that part.

**The branch says which item it is for.** Put the item's id in its name (`feat/acme-m2-4-versioning`) and in the title of its pull request, and in the subject of a commit made anywhere else, or of each commit where the repository merges by rebase or fast-forward, or squashes on another host than GitHub. That is how the work is found from the item later; an id in the text below a subject is not read.

**A built document stays.** No archive folder, and it is not deleted: its state says what it is, and the log links to it.

**Tests a plan asks for.** An end-to-end test carries the tag of the feature it covers (`@feature:<id>`). A test runner's file patterns leave the worktrees folder out, so one branch never runs another's tests.

**Trying and merging.** Unless the repository says otherwise: the user tries the work before it is merged, and a plan that needs no trial says so, with the reason. It is merged on the host by a pull request whose CI is green, as a merge commit, not a squash.

## Finish

1. Run `node <this skill>/scripts/check-process.mjs` and fix every line it prints until it says OK. A `note:` is not a failure. **When git stops the commit or the merge,** as the hooks of Workspace Wayfinder do, the `todo` skill says what to do ("After any change").
2. Commit what this skill wrote apart from other work, with `Wayfinder-Skill: spec-and-plan` as a line of its own at the end of the message: where the repository runs Workspace Wayfinder, its Installed page lists the change from that.
3. Where the repository runs Workspace Wayfinder, a review of the document may be written there after the merge, by its own skills. Nothing here waits for that, and a worktree may leave the workspace out.

## Common mistakes

| Mistake | Fix |
| --- | --- |
| No front matter, or a state of your own (`done`, `blocked`) | One of the six states; what an item waits for is its `Blocked by` |
| A question for the user in a list under "Open questions", with no mark | `**Open question:**` before each: no reader finds a heading alone |
| `approved` written on a draft nobody has settled | `under-review`, until the user says so |
| No Item line, or two | Exactly one: a phase or a TODO |
| Trusting a status written in the text | The front matter's `state`, compared with git: is the work merged? |
| `implemented` before the merge, on another branch | In the branch that ships it, so both land together |
| Moving a built spec to an archive | Leave it; links and the log name its path |
