---
name: todo
description: 'Use when asked to add, list, reprioritise, execute, plan, promote or drop an entry in the repository''s TODO list (TODO.md), or to record a bug or a known problem — "add a todo", "what''s on the todo list", "execute ACME-X-r8d3wnv, no spec, just go", "create a spec and plan for TODO 5", "drop TODO #7".'
---

# TODO list

`TODO.md` holds what is accepted and is not on the roadmap: ideas, small items, and known problems with their workaround, highest priority first. It is markdown that people and agents edit by hand; `scripts/check-process.mjs`, beside this file, says whether it holds together. It needs Node and git, nothing else.

**Where things are.** `node <this skill>/scripts/check-process.mjs --paths` prints where this repository keeps its TODO list, roadmap, log, specs and plans (`docs/` without other settings). `TODO.md`, `ROADMAP.md` and `COMPLETED.md` below mean those files. The repository's own rules, in `AGENTS.md` or `CLAUDE.md`, win over this file. With no TODO list yet, `document-repo` writes the first one.

**An entry stays until its work is done, or somebody drops it.** It may get a spec and a plan and still be an entry. When it closes it leaves this file and gets a row in `COMPLETED.md`, the log. Work that takes several steps, each worth shipping on its own, belongs in `ROADMAP.md` (the `roadmap` skill).

## Format

```markdown
# TODO

Reviewed: 2026-11-18
Prefix: ACME
Areas: app, docs, repo
Sources: idea, user, audit

What belongs here, in a sentence or two.

## ACME-X-r8d3wnv Short imperative title

- **Kind:** bug
- **Area:** app
- **Source:** idea
- **Added:** 2026-11-18
- **Workaround:** Reload the page.

What, why and where, in free markdown. May be empty.
```

The **header**, the paragraph of the `Reviewed:` line, says what the ids and fields may be:

| Line | Means |
| --- | --- |
| `Reviewed:` | the day the file last changed |
| `Prefix:` | what every id starts with, `<P>` below. The roadmap has the same one |
| `Areas:` | the values `Area` may take, here and on the roadmap. A new one is added here on purpose, when the user agrees, never to make an entry pass |
| `Sources:` | the values `Source` may take beside a path that exists: `idea`, `user` (they asked for it), `audit`. One that ends in `:` is a prefix |

An entry's **fields**, in this order; the ones in italics may be left out:

| Field | Holds |
| --- | --- |
| `Kind` | one of the roadmap's `Kinds:`. A problem in what exists today is a `bug` |
| `Area` | one of `Areas:` |
| *`Feature`* | the id of the feature it is about, where the repository has a feature catalogue |
| `Source` | where it came from |
| `Added` | the day it was added |
| *`Workaround`* | what to do until a bug is fixed |
| *`Blocked by`* | what must be done first: ids, or a condition in words, separated by commas |
| *`Spec`*, *`Plan`* | its open spec and plan. One document that holds both is named in both |

- **No state is written.** An entry is specified once its spec is `approved`, planned once its plan is, and blocked while something it is `Blocked by` is not completed.
- **An id is made by the script:** `node <this skill>/scripts/check-process.mjs --new-id todo` prints a new one, `<P>-X-<guid>`. Never make one up or copy one, and never reuse or change one. An entry from before keeps the id it has, `<P>-11`.
- **An id says nothing on its own,** so show the title beside it. Someone may ask for an entry by its id, its title, or the first characters of its guid; when two match, ask which. "TODO 4" is `<P>-4`. An id with another repository's prefix is that repository's entry.
- **File order is priority order,** highest first. Moving an entry does not change its id.

## Operations

| Request | Do |
| --- | --- |
| **add** | Check it is not already an entry, a phase, or an open spec or plan. Write the entry with a new id, placed by priority (end of file if unstated); remove the empty list's placeholder, if it has one. |
| **list** | Read the file; answer id, title, kind and area in file order, and say which are blocked. Do not edit. |
| **execute** ("no spec", "just go") | Read the entry, its Source and what it is blocked by. Implement it with the normal workflow (tests first, verification before claiming done). Close it as `completed`, below, in the same branch. Commit with its id in the message. If it turns out not to be a bounded change, stop and say so instead of growing it. |
| **spec / plan** | Use the entry as the brief, and write the document with the `spec-and-plan` skill. The entry stays, and names it. |
| **promote** | When it turns out to need phases, ask the user first. Then `roadmap` makes the milestone or the phase, with a new id; close the entry as `promoted`. |
| **drop** | Close it as `dropped`. |
| **reprioritise** | Move entries; ids unchanged. |

**"No spec, just go" is an instruction, not a shortcut you take.** When the user says to execute an entry without a
spec or plan, that explicit request overrides the brainstorming / spec / plan workflow for that entry: state in
one or two sentences what you are about to change, then do it. Without those words, an "execute" request for
anything that is not obviously bounded gets the normal design-first treatment.

## Closing an entry

In one commit of the branch that does the work:

1. Take the entry out of `TODO.md`.
2. Add its row at the end of the table in `COMPLETED.md`: `ID`, `Title`, `Outcome`, `Date` (today), `Reference`, `Note`.

| Outcome | When | Reference | Note |
| --- | --- | --- | --- |
| `completed` | the work is in this branch | its spec and plan, if any | only where the title is not enough |
| `promoted` | it became another item | the id it became | — |
| `dropped` | it will not be done | its spec and plan, if any | who decided, and why |

3. Settle its spec and plan, if it has any: the check refuses an open one under a closed entry.
   - `completed`: both `implemented`, with `evidence` (`spec-and-plan`).
   - `dropped`: both `superseded`, with a line in the text saying the entry was dropped. One that is `implemented` stays so.
   - `promoted`: they go with the work. Put the new item's id on their `**Item:**` line and name them on it, or, where it became a milestone, the id of the phase each serves; where they no longer fit it, `superseded`.
4. Look for what it held up: `git grep -n '<id>' -- '*.md'`. A `completed` entry stops blocking by itself; for a `dropped` one, settle each `Blocked by` that names it.

**Two branches that both add a row conflict there.** Keep both rows, unless they are for the same item: then one stays, `completed` where its work was merged.

## After any change

1. Set `Reviewed:` to today, in the log too when it got a row.
2. Run `node <this skill>/scripts/check-process.mjs` and fix every line it prints until it says OK. A `note:` is not a failure.
3. Where the repository runs Workspace Wayfinder, its pages and reviews are refreshed after the merge, by its own skills. Nothing here waits for that, and a worktree may leave the workspace out.

## Common mistakes

| Mistake | Fix |
| --- | --- |
| Making up an id, or counting on from the last one | `--new-id todo` |
| Copying an entry with its id | The check refuses the second one: give the copy an id of its own |
| Marking an entry "done" in place, or deleting it without a row | Close it: off this list, and a row in the log |
| Writing `Status:` on an entry | Its spec, its plan and `Blocked by` say it |
| A problem written with no way around it, where there is one | `Workaround` |
| Putting a multi-week outcome here | That is a milestone; use `roadmap` |
| The check says the list is from before 0.8.0 | `document-repo`, "Moving older lists" |
