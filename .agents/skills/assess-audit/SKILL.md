---
name: assess-audit
description: Use when asked to review, audit, or refresh the repository's documentation status — which markdown docs are stale, superseded, or current, which specs and plans are unimplemented — or the Audit area of the Engineering Workspace, its reviews and its Documentation list, after a spec ships, a plan merges, or a doc is rewritten.
---

# Assess Audit

Read `REPOSITORY.md` beside this file first, if it exists: it holds this repository's own rules for this skill, and they take precedence over the examples here. It keeps two things apart, each under its heading: `## Rules`, which hold until someone changes them, and `## Last run`, which each run writes again (what was chosen or left out, and why). A file without the headings gets them on the next run.

**GitHub first.** Before this skill writes or changes any file, run `wayfinder github` from the workspace folder's install: `pnpm --dir <folder> exec wayfinder github` at the repository's root, where `<folder>` is the workspace folder, which holds the config `wayfinder.config` names (in the kit's own repository `node bin/wayfinder.mjs github`; in a workspace the kit hosts, `node ../../bin/wayfinder.mjs github` from its folder). It checks that the GitHub CLI (gh) is installed, that `WAYFINDER_GH_USER` (in the environment, else the repository's `.env`) names the GitHub account this repository uses, that gh has a login for it, and that the account can read the repository. Which account a repository uses is never assumed. When the check fails, stop and show the user what it printed: ask them to fix it, or to say to skip it. Go on without it only when the user says to skip, and for this run only; a skip is never assumed, and never carried to another run. Read GitHub only through gh as that account (`GH_TOKEN="$(gh auth token --user <login>)" gh …`, the login the check printed; `ghRun` in the kit's `check/github.mjs` for a script), never with gh's default login, a token already in the environment, or another client.

**Where it runs.** Where the workspace folder is checked out: the main checkout, and not a worktree, whose folder is empty. The folder is a repository of its own (an install from before 0.9.0 has it as a plain folder): commit what this run writes in it there, on its `main` branch, and push it with `pnpm -C <workspace folder> exec wayfinder push`. That checks the changed files first and forces nothing; where it names files that both sides changed, the user says which stands. What this run writes in the repository's own files goes on a branch of the repository, and `pnpm -C <workspace folder> exec wayfinder pointer`, run on that branch, takes the folder's new commit along. In both, commit it apart from other work, with `Wayfinder-Skill: assess-audit` as a line of its own at the end of the message: About's Installed page lists what each skill changed in the repository from those lines.

## Overview

Keep the Engineering Workspace's **Audit** area accurate. This skill owns the reviews folder and its index, and compares every document with the repository. The documents the area reads belong to the process skills, which work without the workspace: this skill uses them for each change it makes there.

| Page | Source (`areas.audit` setting) | What it holds | Date | Written with |
| --- | --- | --- | --- | --- |
| `/audit/ledger/*`, `/audit/document/*` | the reviews folder (`reviews`, default `docs/reviews`) and each spec's and plan's front matter (`specDirs`) | `<reviews>/index.md`'s `kinds` (the All markdowns sections), one review file per reviewed document, and the state of every spec and plan in its own front matter | the index's `reviewedAt` | this skill; a spec's or plan's front matter, `spec-and-plan` |
| `/audit/documentation/:doc` | `<reviews>/index.md`'s `documents` | the Documentation list | the index's `reviewedAt` | this skill |
| `/audit/implementation/needs-a-human` | the roadmap, the TODO list, each spec's and plan's front matter, and the marks `**Open question:**` in any document | the specs and plans to approve, the items that wait for something no other item brings about, the open questions | none of its own | `spec-and-plan`, `roadmap`, `todo` |
| `/audit/implementation/understanding` | the exported page `generated/changed-since-review.md` in the workspace folder, and the feature files | the documents whose code changed since they were reviewed, and the features whose page says nothing | the day of the record | `wayfinder export --history`; a feature file, `assess-features` |
| `/audit/implementation/trail/<id>` | the exported page `generated/trail.md` in the workspace folder, the lists, the ledger and the feature files | for one item: its spec and plan, the features about it, and the pull requests, branches and commits that carried it | the day of the record | `wayfinder export --trail`; a feature's `roadmap`, `assess-features` |
| `/audit/implementation/features` | the feature audit (`featureAudit`), JSON | dead code and other findings | its `reviewedAt` | `assess-feature-audit` |
| `/audit/implementation/ui-gaps` | the register of UI gaps (`uiGaps`, default `docs/UI-GAPS.md`), when there is one | product UI built by hand that a shared component should replace | its `Reviewed:` line | `assess-ui-gaps` |
| `/audit/implementation/architecture` | the architecture document (`architecture`) | "Stack summary" tables and the "Planned migrations" list | its `Reviewed:` line | `document-repo` |
| `/audit/implementation/roadmap` | the roadmap (`roadmap`) | milestones, phases, Sequence, Completed | its `Reviewed:` line | `roadmap` |
| `/audit/implementation/todo` | the TODO list (`todo`) | numbered unplanned items | its `Reviewed:` line | `todo` |

The roadmap, the TODO list and the architecture document are all required (`areas.audit` names each; the area throws at load without one), and the `document-repo` skill writes them first (see First run). A file with nothing to say yet holds a placeholder that says why (`docs/formats.md`, "The document set"): it is listed by the checks, never a failure.

The whole area is one Wayfinder module (`createAuditArea`, the kit's `src/audit/`). Which files it reads comes from the workspace config (the file the root `package.json` `wayfinder.config` names), `areas.audit`; the house conventions are in the roadmap's and the TODO list's headers (below):

| Setting | Means |
| --- | --- |
| `roadmap`, `todo`, `architecture` | the three markdown files, all required; a collection of the config's `content` must cover each |
| `reviews` | the folder of the review files, and its `index.md`; a `content` collection must cover every markdown file in it, dot-directories included (a glob enters a dot-directory only where its pattern names one, so a review under `.agents/` needs a pattern naming it) |
| `featureAudit` | the feature audit, JSON; a `content` collection must cover it. Its type and the reviews' are the kit's `check/audit-registries.d.mts` |
| `specDirs` | the directories of specs and plans (default `docs/specs`, `docs/plans`): the first holds specs, the others plans; each document's state is its own front matter |
| `ignore` | path prefixes of tracked markdown that needs no review (agent worktrees, say) |
| `linkExempt` | path prefixes whose markdown links are not checked (a fixture that links to a missing page on purpose) |

This skill uses the names `ROADMAP.md`, `TODO.md`, `COMPLETED.md` and `ARCHITECTURE.md` for whatever files `roadmap`, `todo`, `completed` (without it, `COMPLETED.md` beside the roadmap) and `architecture` name, and `<P>` for the prefix.

What their ids and fields may be, the roadmap and the TODO list say in their own headers (`Prefix:`, `Kinds:`, `Areas:`, `Sources:`); the `roadmap` and `todo` skills have the formats. The log, `COMPLETED.md`, has every item that is closed. Every id carries the prefix: `<P>-M-<guid>` a milestone, `<P>-M-<n>-<guid>-<guid>` a phase, `<P>-X-<guid>` a TODO entry; an item from before 0.8.0 keeps its counted id (`<P>-M4`, `<P>-M4.2`, `<P>-X7`, `<P>-12`). No state is written on an item: it follows from its spec, its plan and what blocks it.

The markdown files are parsed by the kit's `check/audit-markdown.mjs`; the reviews folder and the specs' and plans' front matter are read by the kit's `check/audit-registries.mjs` (`readAuditMarkdown`), which the workspace app, its search index and the check scripts all share. **A malformed file, front matter or review, or a kind or area the header does not list, breaks the workspace build** (the readers name the file, e.g. `docs/specs/x.md state "shiped" is not one of …`), so keep to the formats below and run the drift check after every edit. Format reference: the kit's `docs/formats.md`, "The spec ledger and reviews" (installed: `node_modules/@salientform/workspace-wayfinder/docs/formats.md`).

**A question a document leaves open** for a person gets the mark `**Open question:**` in front of it (`docs/formats.md`, "Open questions"), so that Needs a human lists it. When a review finds one without the mark, or one that a person has answered since, have it corrected through the skill that owns the document (`roadmap`, `todo`, `spec-and-plan`); in any other document set the mark, or their answer, yourself. Never answer one in their place.

**The ledger is the files.** A review finding goes in its review file (`<reviews>/<reviewed path without .md>.review.md`, one per reviewed document) and a spec's or plan's state in its own front matter; there is no separate report and no JSON. Recommendations stay recommendations — this skill does not move or delete the reviewed documents, and corrects one only through the skill that owns it.

## First run

On a repository whose Audit area is new (the onboarding, `wayfinder-onboard` §3 steps 7 and 8, then its first runs,
§4), the files this skill owns are written afresh, from the repository, and its settings derived, in two parts.

**Settings.** Run `node .agents/skills/assess-audit/scripts/propose.mjs` once the documents are written (step 1 below).
It proposes, with where it read each:

| Setting | Proposed from |
| --- | --- |
| `specDirs` | the directories of markdown whose front matter has a spec or plan `state` (a directory with `spec` in its path first), else `docs/specs` and `docs/plans` |
| `docs/ROADMAP.md Kinds:` | the default three (`feature`, `infrastructure`, `migration`), then any other `Kind:` value the roadmap uses, so the next phase may be of any of them |
| `docs/TODO.md Areas:` | the `Area:` values the TODO list uses, in the order it first uses them, else `app`, `docs`, `repo` |
| `docs/TODO.md Sources:` | `idea`, then each `Source:` value of the TODO list that is not a path (`other-repo:` for `other-repo:docs/x.md`), and `feature-audit:` with a feature audit |
| `ignore` | the fixture directories and agents' scratch copies that hold tracked markdown (`src/test-fixtures/`, `.claude/worktrees/`) |

Write the first and the last into `areas.audit`, and the three named by a document into that document's header. A value the repository will use but does not yet (a TODO area for planned work) may be
added; record it, with why, in this skill's `REPOSITORY.md` under the table the script printed. `linkExempt` is
judged: the script lists each broken link; fix it, or exempt a path prefix whose links are broken on purpose.

**Registries,** in this order:

1. **The three documents** come from the `document-repo` skill, which writes the whole document set. It reads the
   repository's own records (an existing roadmap, TODO list or architecture document in any shape and place, a README
   section of planned work or caveats, the specs and plans) and rewrites each into the format, keeping its wording and
   its ids; an existing file is moved, never kept beside a second copy. Repository files only: no issue tracker or
   other outside source. The roadmap's open phases come from the active specs and plans and any list of planned work,
   and the log's rows from the `implemented` ones; with none, the roadmap holds the placeholder under Sequence. The
   architecture document has its six sections (`docs/formats.md`, "The architecture document"), each with what the
   repository says or a placeholder.
   **Ids written bare.** Where the repository's documents carried ids without the prefix (a roadmap, TODO list, specs
   and plans written before the kit: `M12.3`, `X2`, TODO `#7`), run
   `node .agents/skills/document-repo/scripts/add-id-prefix.mjs --prefix <P>` once the documents are in
   place. It is a dry run: per file, how many ids it would change, and the total. Then run it with `--write`, which also
   writes the `Prefix:` line into the two headers that lack it. It
   changes an id only where the checks read one (the roadmap's headings, Sequence
   and `Blocked by`, the TODO headings, the stack `Ref`s and Planned migrations, the `**Item:**` and `**Milestone:**` lines,
   `tracked` and a feature's `roadmap`), and the anchors of the headings it renamed; an id already prefixed is left,
   so a second run changes nothing. The ids it lists as left (another prefix, or no id at all) are yours to fix. It
   never rewrites prose: `--prose` lists what reads like a bare id there; rewrite the ones that are this
   repository's, and leave a chip's name or another repository's id as written (`docs/formats.md`, "Adding the prefix
   to existing ids").
In the onboarding, steps 2 and 3 are its §3 step 8, done once there: the first run checks them and writes nothing
new. On a repository the onboarding did not just run on, the first run does them.

2. **Front matter and Item lines.** Every document directly in `specDirs` gets its front matter and the
   `**Item:**` line of the phase or TODO step 1 gave it (`spec-and-plan`); an open item names its open spec and plan.
3. **Reviews.** Stage everything written, then review the markdown files on which a reader needs a verdict (steps 2 to 6), the
   eight documents first, and fill the index's Documentation list (step 8). A review is optional: the check only notes a
   file without one. With the area in the config and the index
   written, `propose.mjs --write` drafts a stub for each file without a review: its `path`, its `kind` (from the
   index's kinds: `spec` and `plan` under `specDirs`, `config` for an agent's or a tool's configuration, else
   `documentation`) and its `lastModified` (git's last commit, or today for a change not committed) filled, and
   `verdict: drafted`. Read each document, then set the verdict, replace the drafted recommendation and add the
   other sections it needs; delete the stub of a file that needs no review. A directory that wants one review gets it by
   hand, and its files' stubs are deleted. The
   check names every stub still drafted.
4. **Check.** The drift check (step 1 below), then the check script, until both print their OK lines. Read each
   placeholder they list after it and make sure it is true.

A review that is there already is updated in place: a section as an earlier run of this skill wrote it (`documents.json` in
the workspace folder lists those) is written afresh, and every other is a person's, whose facts stay (`docs/formats.md`,
"What an install keeps"). The review of a document that is gone is deleted; what a person wrote in it goes to
`docs/to-review/`. The repository's own records are sources: they are read as step 1 says.

After every run that writes a review or the architecture document, record it: `pnpm --dir <workspace folder> exec
wayfinder documents --wrote <file>…` (in the kit's own repository `node bin/wayfinder.mjs documents --wrote <file>…`),
paths from the repository's root. Commit the ones people changed before a run starts.

## Workflow

### 1. Run the drift check first

```bash
node .agents/skills/assess-audit/scripts/check-audit-registries.mjs
```

The script runs the kit's rules: the markdown files' (the kit's `check/audit-implementation.mjs`) and the ledger's and documents' (the kit's `check/audit-ledger.mjs`), both configured by `areas.audit`, plus any `audit` problems the hooks file's (`wayfinder.hooks`) `extraChecks` hook adds. It exits non-zero when a front matter block, review or the index does not parse or a field is malformed, a review's `path` differs from its file name, a file in the reviews folder is neither `index.md` nor a `.review.md`, no `content` collection covers a review or a ledger document, a tracked `.md` file outside `ignore` and the reviews folder has no review (exact path or covering directory), a reviewed path no longer exists, a path in the index's `documents` is missing on disk, a `lastModified` date fails the date rule below, `ROADMAP.md` / `TODO.md` / `COMPLETED.md` / the ARCHITECTURE.md sections do not parse (a roadmap or a TODO list from before 0.8.0 is one problem, which names `document-repo`'s "Moving older lists") or name an id or path that does not resolve, an ARCHITECTURE.md section (Overview, Repository layout, Running it, Deployment) is missing or empty, the roadmap has no open milestone and no placeholder under Sequence, or a placeholder sits beside a listed phase or a TODO entry, an item's Spec / Plan is not an open spec or plan (an active `state` in its front matter), an id is on two lists, on a list and in the log, or beyond the log's last counted one, a `Blocked by` names an id that is nowhere or closes a circle, a review with a `## Future content` section has no resolvable `tracked` ids, a spec or plan lacks an `**Item:**` line (`**Milestone:**` in one from before 0.8.0) or its id disagrees with its spec's or does not resolve, an open spec's or plan's item does not name it, a relative link in tracked markdown points at a path that does not exist (the path only: its `#anchor` is not checked; code blocks and `linkExempt` excepted; the kit's `check/links.mjs`), or any of the six dates fails the date rule below. Fix every line it prints: a broken link gets its path fixed or the link removed, never left to fall through to the repository host.

### 2. Inventory

```bash
git ls-files '*.md' | grep -v node_modules
git log -1 --format=%ad --date=short -- <path>        # when the file last changed: read it, then date the review yourself
git status --short --ignored <dir>                     # untracked / ignored stragglers (agent and tool scratch directories)
```

Where the workspace folder is a submodule, git answers for each repository apart: run the first command in the folder too (`git -C <folder> …`), and the other two there for a path in it, given from the folder.

Ignore the paths under `areas.audit.ignore` and generated test reports.

### 3. Verify each document against the code — do not trust prose

| Claim type | How to verify |
|---|---|
| "X exists / is missing" (apps, libs, components, routes) | `ls` the source roots; read the component library's barrel; grep the router for the route path |
| Issue lists (lint, a11y, tests, console.log) | grep the source; count `*.test.*`; read the components the document names |
| Package names, config files (package names, export conditions, theme preset) | `ls` the package; read `package.json` `name` and `exports` |
| Spec/plan implementation | `git log --oneline <integration branch> --grep=<keyword>`, `git branch --merged <integration branch>`, grep the feature's code for the spec's nouns |
| Decisions | Compare against `ARCHITECTURE.md` and the phase it names in `ROADMAP.md` — later decisions win; earlier specs become `conflicting` or `superseded` |
| Referenced docs | Every `.md` path a document cites must exist (`ls`) |

Record *how* you verified in the review's `## Stale content` ("verified: no auth routes in the API"), so the next pass can re-check quickly.

### 4. Classify

`verdict` in each review's front matter:

- `current` — accurate; note any minor nits under `## Stale content` anyway
- `partially-stale` — mostly right, named sections wrong
- `stale` — describes a repo state that no longer exists
- `superseded` — replaced by another doc; cite it in `ref`
- `done` — spec/plan whose work shipped (still a valid historical record)
- `conflicting` — contradicts a later decision; cite it in `ref`
- `wrong` — factually incorrect (e.g. wrong product name)

A review's `## Future content` captures roadmap items, TODOs, follow-ups, and "not yet implemented" tables — even for `current` docs. Every review with `## Future content` also carries `tracked: [...]` saying where that work now lives (step 5). `ROADMAP.md` and `TODO.md` themselves carry no `## Future content` — they *are* the future content. `recommendation` is one imperative sentence: keep / update X / archive / delete / rewrite.

Group entries (an archive directory, the skills directory `areas.about.skillsDir`) are fine when the verdict and action are identical for every file in the tree.

### 5. Track every `## Future content`

Each review with `## Future content` needs a non-empty `tracked` list in its front matter. A token is one of:

- a TODO id — `'<P>-12'` — an entry in `TODO.md` (small or unplanned work);
- a phase or milestone id — `'<P>-M2.4'`, `'<P>-M3'` — in `ROADMAP.md`, open or completed, or an X id — `'<P>-X4'`;
- a spec or plan path (one with front matter in `specDirs`), when a spec covers it and it is not on the roadmap.

A document whose future work has no such home gets no `## Future content` (and no `tracked`): the check refuses one without the other. A list the repository keeps in its own form (a free-form `TODO.md`, say) is like `ROADMAP.md` here: it *is* the future content, so its review has no `## Future content`, says nothing under `## Stale content` that is not stale, and says what the file is in `## Recommendation` ("Keep it as the repository's own list of deferred work; it is the future content itself").

For each such review, read the document and decide where its future work belongs:

- **Already a phase or a TODO entry** → name it.
- **Milestone-sized, decided, has a deciding document** → add a phase (the `roadmap` skill) and name it.
- **Small, undecided, or an idea** → add a `TODO.md` entry with the `todo` skill and name it.
- **Shipped or dropped** → remove the `## Future content` section and `tracked` together.

The `todo` and `roadmap` skills repair no `tracked` list, since they may run where there is no workspace: an item that is closed leaves its id here. This skill repoints it at what the work became (a promoted item's row in the log names it), or removes it with the `## Future content` section. The check script (`areas.about.checkScript`, default `workspace:check`) notes an unresolved token, and does not fail on it.

### 6. Update the reviews

Reviews are markdown, in the format of the kit's `docs/formats.md`. A review is optional: a new document may get a review file; a document that has one changes its file; omit an optional key rather than writing it empty. A review's `kind` is an `id` from the index's `kinds`; a new section of the All markdowns page is a new `kinds` entry (`{ id: …, label: … }`), in page order. When a plan has merged, its review and its spec's have the verdict `done`, and recommend keeping the file: a built spec or plan stays where it is.

### 7. Bring the documents up to what step 3 found

Each with the skill that owns it, whose format and rules hold; none of them is repeated here:

| Found | Skill |
| --- | --- |
| a spec or plan whose `state`, `evidence`, `followUps`, `spec` or Item line is wrong: a plan that merged is `implemented`, a decision overtaken is `superseded` or `conflicting` | `spec-and-plan` |
| a shipped phase still open, a closed item with no row in the log, an open spec with no item, a Sequence out of order | `roadmap` |
| a stack row or a planned migration that is no longer so | `document-repo` (`ARCHITECTURE.md`) |
| small work or a problem found on the way | `todo` |

The Unimplemented page shows a plan's card in place of its spec's when the plan names it (`spec`), and the Implemented page links back to its item by the Item line.

### 8. Update the documents (the index's `documents`)

The Documentation list is what somebody new to the repository reads, in the order to read it, usually five to ten documents:

- **On it:** the README, the architecture and the roadmap, then the few guides on running, changing, deploying and releasing the product, and any one document that everybody here is expected to know.
- **Not on it:** what has a place of its own in the workspace (specs and plans, the READMEs of parts, Platform Docs, commands, features), instructions for agents, handoffs, and anything archived.

A document that is not on the list is not lost: its All markdowns row opens it, a link to it opens it, and search finds it, wherever a content collection covers it.

Add a document (`id`, `title`, `path`, `description`, optional `anchor`) to `<reviews>/index.md`'s `documents` for any new one of the first kind; remove entries whose files were archived or deleted, or that belong to the second. The `id` is lowercase kebab, unique, and the `/audit/documentation/<id>` URL segment; the order is the nav order. The kit reads each `path` through the content manifest at load and throws for one no collection covers (the config's `content` — extend the markdown collection if the file lives outside the directories it covers). Keep `path` equal to the reviewed file's path (its review's `path`) so the badge cross-reference works. A relative link to a listed document from any rendered markdown lands on its Documentation page.

### 9. Finish

- Bump the index's `reviewedAt` when any review or front matter changed.
- Re-run the drift check.
- Run the workspace's check (`pnpm -C <workspace folder> check`) and whichever of lint, typecheck and tests the repository has (its root `package.json` scripts; a `REPOSITORY.md` beside this skill may add others) — a malformed registry or an uncovered document path throws when the workspace loads, so lint and typecheck alone are not enough.
- Then open the area on the workspace dev server and click through `/audit/ledger/doc-review` (menu label "All markdowns"), `/audit/ledger/implemented`, `/audit/ledger/unimplemented` (the area landing), `/audit/implementation/architecture`, `/audit/implementation/roadmap`, `/audit/implementation/todo`, and `/audit/documentation/:doc` for at least one doc. Confirm the verdict filter works, the todo area filter, that a stack row's roadmap Ref lands on its phase, and that the search palette finds a phase, a TODO and a stack row by title.

**Date rule:** every "last modified" date — the owning date of a registry (the index's `reviewedAt`, the feature audit's `reviewedAt`, or the `Reviewed: YYYY-MM-DD` line of a markdown registry) and each review's `lastModified` — is the date the file was actually last modified: a valid ISO date, not after today. It is not tied to git: set it on the day you make the change, and leave it alone when the change is committed, rebased or merged on a later day. The architecture document's `Reviewed:` line is also set by whoever read it whole against the code and found it right. Only the owning skill writes a registry date; whoever edits a reviewed document sets its `lastModified`.

## Common Mistakes

| Mistake | Fix |
|---|---|
| Writing a report about the reviews | Update each document's review file; the pages are the report |
| YAML the parser rejects | Quote a value with `: `, a leading `#`, or a `{a,b}` brace (`'…'`); the reader names the file and line |
| A review whose `kind` is not in `kinds` | Use an existing `kinds` id, or add the section to `kinds` deliberately |
| Moving a review to another name | The file name and `path` must agree: `<reviews>/<path without .md>.review.md` |
| Trusting a document's status line | Check git history / merged branches — shipped plans can still say "pending" |
| Marking a doc stale without evidence | `## Stale content` must say what is wrong *and* how you checked |
| Missing untracked stragglers | Run `git status --short --ignored` on the agent and tool scratch directories |
| Treating a later ARCHITECTURE decision as a conflict *in ARCHITECTURE* | The older spec is the `conflicting` one; ARCHITECTURE is the source of truth |
| Leaving a documents `path` pointing at a moved file | The kit throws at load; update the index's `documents` when archiving |
| Keeping the repository's own roadmap, TODO list or architecture notes beside the three files, in another shape | Move them into the three (`document-repo`), so there is one copy |
| Editing the roadmap, the TODO list, a spec or the architecture document from this file's description | Use the skill that owns it (step 7): it has the format |
| Removing a placeholder with nothing to replace it, or leaving one beside real content | A placeholder goes only when its section has content; the check refuses an empty roadmap without one |
| Writing `## Future content` without `tracked` | The check refuses it. Every future item lives somewhere: a TODO id `<P>-<n>`, a roadmap id, or a spec path |
| Leaving a link whose target was moved or never existed | The check script refuses it; point it at the file's current path or remove the link (keep the text) |
| Applying the recommendations while reviewing | Out of scope here; propose them and let the user decide |
| Adding, renaming or removing a registry or a registry key without telling About | Rebuild the About manifest, never edit it: `node <skillsDir>/assess-workspace/scripts/propose.mjs --write` (`assess-workspace`) |
