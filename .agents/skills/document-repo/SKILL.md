---
name: document-repo
description: Use when asked to document a repository, to write or refresh its document set — ABOUT, SKILLS, ARCHITECTURE, ROADMAP, FEATURES, TODO, COMPLETED and SETUP in docs/ — or when one of those documents is missing, out of date, in the format from before 0.8.0 or still a placeholder, or a skill is added to or removed from the repository.
---

# Document the repository

This skill writes and refreshes a repository's **document set**: eight markdown documents in `docs/`. Every document is written from what the repository already says about itself — its files, its
manifests, its configs, its README and docs, its git history — never from invention. A document the repository has nothing for yet is still written: as a **placeholder file** that says why, and
what would fill it. A section with nothing to say is a placeholder too, beside sections that have content.

It works the same in every repository, with Workspace Wayfinder or without, and in a worktree that leaves the workspace out. Its scripts, beside this file in `scripts/`, need Node and git, nothing else:

| Script | Does |
| --- | --- |
| `check-process.mjs` | checks the document set, the roadmap, the TODO list, the log and every spec and plan; `--paths` prints where each document is (`docs/`, unless the repository's settings name another place), `--new-id` makes an id, `--pointer` takes the workspace's last pushed commit along where the workspace is a submodule (`todo`, "Closing an entry"), and `--move` brings older lists into the format (below) |
| `list-skills.mjs` | lists the skills `SKILLS.md` must name |
| `find-voice-signs.mjs` | lists the plain signs of a feature told in the wrong voice |
| `add-id-prefix.mjs` | gives bare ids their prefix |
| `draft-packages.mjs` | drafts the diagram of the repository's packages and what each may import, for `ARCHITECTURE.md` |

The repository's own rules, in `AGENTS.md` or `CLAUDE.md`, win over this file.

| Document | Holds | Owned after the first run by |
| --- | --- | --- |
| `ABOUT.md` | what the repository is, who it is for, its state, and where each other document is | this skill |
| `SKILLS.md` | the skills the repository keeps (below) | this skill |
| `ARCHITECTURE.md` | layout, stack summary, running it, deployment, planned migrations | this skill |
| `ROADMAP.md` | planned work: milestones, phases, their order | the `roadmap` skill |
| `FEATURES.md` | what the product does, one section per feature | this skill; with a feature catalogue, a list of its files |
| `TODO.md` | ideas, small items and known problems | the `todo` skill |
| `COMPLETED.md` | the log: every item that was completed, promoted or dropped | the `roadmap` and `todo` skills |
| `SETUP.md` | requirements, install, configure, run, test, build, release | this skill |

The templates beside this file (`templates/`) give each document's shape, all eight but `PLACEHOLDER.md`'s (a
placeholder file's). `__TODAY__` is today (`YYYY-MM-DD`), `__PRODUCT__` the product's name as its users know
it, `__ID_PREFIX__` the id prefix (the `Prefix:` line an existing roadmap or TODO list has in its header; the one the
onboarding settled; else the initials of the repository's name in capitals, `workspace-wayfinder` → `WW`), and every other `__NAME__` the text it
names; none may remain (`grep -n '__[A-Z_]*__' docs/*.md`). A template's
example row or section is replaced by the real ones, or by a placeholder.

## Placeholders

Plain CommonMark, two labelled lines in one blockquote, exactly:

```markdown
> **Not generated yet.** No deployment configuration was found in this repository.
> **To fill:** add the deployment (a CI workflow or a platform file), then run `document-repo`.
```

- **The reason** says what was looked for and not found, specifically enough that a reader can check it.
- **To fill** says what would fill it: a file to add, a decision to make, a skill to run.
- A **placeholder file** is the document's title, its `Reviewed:` line, one sentence on what the document will hold,
  and one placeholder, with no `## ` section (`templates/PLACEHOLDER.md`). Write one only when the repository has
  nothing for any of the document's sections.
- A **placeholder section** is the section's heading and a placeholder under it.
- A placeholder is never left beside real content for the same section: when the content exists, it replaces the
  placeholder.
- A placeholder inside a fenced code block is an example of the format, and is not read as one.

## Workflow

1. **Inventory.** `node <this skill>/scripts/check-process.mjs` lists what is missing and malformed;
   `.../list-skills.mjs` lists the skills `SKILLS.md` must name. Read each existing document, wherever it is: a
   document of the same kind elsewhere (a root `TODO.md`, `ROADMAP.md`, `SETUP.md` or `CONTRIBUTING.md`, a README
   section "Roadmap", "Known issues", "Getting started") is the source for its document.
2. **Move, then rewrite.** An existing document of the set in another place moves into `docs/` with `git mv`, so its
   history follows (git keeps it while the file stays similar; the rewrite below may change it past that, which is expected), and every mention of it is updated: links and prose in markdown, and comments and strings in code (`git grep -n '<old path>'`). A document in
   another shape is rewritten into the format, keeping its wording. An item that has a number keeps it, with the prefix: `#4` becomes
   `<P>-4`, `M2.1` becomes `<P>-M2.1`, and every mention of them in the repository's markdown follows. A document already in the format but with bare ids keeps its place; `scripts/add-id-prefix.mjs --prefix <P>` adds the prefix wherever the checks read an id, in it and in every spec, plan and review. It only prints what it would change until it has `--write`; it never rewrites prose, and `--prose` lists what reads like a bare id there, for you to judge. An item with no
   number gets an id from `check-process.mjs --new-id`. Numbers that were kept go no further: `COMPLETED.md` names the last of them on its `Old ids end at:` line
   (the highest TODO entry's, and the highest phase's of each open milestone), and each open milestone with a number has a `Guid:` line under its heading, whose guid
   is the last part of a `--new-id milestone`. An entry's `Added` is the day it first appeared in git (`git log -S`), or today;
   its `Source` is where it came from as the list says, for an entry or its group (a group's heading, `Asked for by X`,
   gives `x`), else `idea`; a group's introduction is copied into the body of each of its entries, so each reads on its
   own. An entry's `Area` is the part of the repository it touches, named after its top-level folders (`app`, `cli`,
   `docs`), and so is a phase's; write each one used in the TODO list's `Areas:` line, each `Kind` used in the roadmap's
   `Kinds:` (a known problem is a `bug`), and each `Source` that is not a path in `Sources:` since the check
   fails on any other. An item names its open spec and plan, and where the user
   has settled one of them its state is `approved`: ask, never guess. An item that is done is a row of `COMPLETED.md`.
   A document already in the format is refreshed, not rewritten: a section as an earlier run of this skill wrote it is
   written afresh, and in every other the format is brought to a person's words, whose facts stay
   (`documents.json` in the workspace folder lists the sections this skill
   wrote; where it is not in the checkout, every section is a person's). Commit the documents before writing any, so git holds what they said.
3. **Write each document** from its sources (below), in the order of the table: `ABOUT.md` last in practice, since it
   summarises the others.
4. **Check.** Run `check-process.mjs` until it prints its OK line. **When git stops the commit or the merge,** as the hooks of Workspace Wayfinder do, the `todo` skill says what to do ("After any change"). Its placeholders print after it: read each one,
   and make sure it is true — that the repository really has nothing for it.
5. **Links.** Every link in the documents resolves: a relative link from `docs/` to a repository path that exists
   (`../README.md`, `specs/<file>.md`). Look at each one: no script here does.
6. **Reviewed.** Every document written or changed gets today in its `Reviewed:` line, and so does one that was read whole
   against the repository and found right; one that nobody read keeps its date.
7. **Record.** Only where the workspace folder is in the checkout, `pnpm --dir <workspace folder> exec wayfinder documents --wrote
   <file>…` (in the kit's own repository `node bin/wayfinder.mjs documents --wrote <file>…`), paths from the
   repository's root, with `ABOUT.md`, `SKILLS.md`, `ARCHITECTURE.md`, `FEATURES.md` and `SETUP.md` as far as this run wrote
   them. It records which sections are this skill's, so that a later run may write them afresh. The roadmap, the TODO list
   and the log are never recorded: they hold what people decided. Leave out a document whose words you moved from another
   that is now gone: they are people's.
8. **Commit,** unless another skill runs this one, as `wayfinder-onboard` does: that one says when, and whether, to commit. Commit what this skill wrote apart from other work, with `Wayfinder-Skill: document-repo` as a line of its own at the end of the message: where the repository runs Workspace Wayfinder, its Installed page lists the change from that.

## Moving older lists

A roadmap and a TODO list from before 0.8.0 have a `Status` on each phase, a `Next ID`, and a "Completed" table in the roadmap; the check refuses them and names this. The script moves them, keeps every id, and writes nothing until it has every answer:

1. Commit the documents.
2. `node <this skill>/scripts/check-process.mjs --move > questions.json`, outside the repository's folders. The questions are what the documents do not say: each phase's area, each TODO's kind, which open specs and plans the user has approved, what became of a retired number whose words do not say, and the like. It stops, saying so, where an item names several plans: each further one becomes an item of its own, or is `superseded`, first.
3. Answer from what the documents and the user say. Ask the user which specs and plans they have approved, unless a document says it.
   When there is nothing to ask, it prints what it would write instead: leave `--answers` out from here on. An answer can lead to another question; add that one to the file.
4. `--move --answers questions.json` prints what it would write. Read it, then run it again with `--write`.
5. Do what it lists as left to do: introductions that tell of the older format, and mentions of `ISSUES.md`. What it had no place for is in `docs/to-review/moved-lists.md`; show it to the user.
6. Run the check, and commit the move alone.

`ISSUES.md` goes: each issue becomes a TODO entry of kind `bug` with its workaround, and a new id. What "Completed", "Outside the roadmap" and "Retired numbers" said is in `COMPLETED.md`.

## Each document

**`ABOUT.md`** (`templates/ABOUT.md`): the opening paragraph says what the repository is and who uses it, from the
README's opening and `package.json`'s `description`. **State**: the version (`package.json`, the latest tag), whether
it is released or deployed and where, its licence. **The documents**: a row for each of the other seven, linked, with
what it holds, and "placeholder" where it is one. **Elsewhere**: the README and any other entry point a reader needs
(a contributing guide, a design site, a deployed app), linked. It never repeats what another document holds.

**`SKILLS.md`** (`templates/SKILLS.md`): the skills a repository keeps, from `list-skills.mjs`, which finds them in
the skills directory, the agent directories (`.agents/skills`, `.claude/skills`, `.opencode/skills`) and, in the kit's
own repository, `skills/`.
- **Repository skills**: the repository's own skills — custom to it and kept in it. Each row: the skill's name in
  backticks, one short sentence on what it does (written fresh: not the `description`, which says when to use it),
  and its path.
- **Wayfinder skills collection**: the kit's skills installed in the repository, in a section of their own, each with
  what it does and a link to its `REPOSITORY.md` where the repository has written one (`—` where not; the check fails
  on a missing or wrong link). In the kit's own repository the
  collection's source is its own `skills/`: they are the repository's own skills, and there is no collection section.
- Not listed: a vendor's skills (recorded in `skills-lock.json`), the user's or a plugin's (a link that resolves
  outside the repository), and agents' built-in commands. `list-skills.mjs` names what it leaves out.
- With no skill of its own, the Repository skills section is left out (the kit's collection is still listed); with no
  skill at all, `SKILLS.md` is a placeholder file. The check fails while the lists and the repository differ.

**`ARCHITECTURE.md`** (`templates/ARCHITECTURE.md`): the kit's format requires `Reviewed:` and these six sections, in
this order, each from its sources. The check fails on a missing or empty one; a placeholder is content:

| Section | Holds | Read from |
| --- | --- | --- |
| `## Overview` | what it is and who uses it, one paragraph | the README's opening, `package.json` `description` |
| `## Repository layout` | each top-level directory and package, one line each | the tree, workspace manifests, package READMEs |
| `## Stack summary` | one `### <Area>` per layer present, a row per item at its installed major version, `current` | `package.json` files, the lockfile, config files; each `Ref` a path that exists or a `§<n>` |
| `## Running it` | each command that starts, tests and builds it, with its port, one line each; the steps in full are `SETUP.md`'s | `package.json` scripts, the repository's port rules |
| `## Deployment` | where it is deployed or published, and what does it | CI workflows, container and platform files |
| `## Planned migrations` | a bullet per open roadmap phase that changes the architecture | the roadmap |

**The diagram.** A repository with more than one package gets one, under `## Repository layout`, above the table: which packages there are, and what each
may import. `node <this skill>/scripts/draft-packages.mjs` prints it as a `mermaid` block, read from the package manager's workspace and the
manifests, or says why there is none.

- Correct its arrows by the repository's own rule, where a lint rule or a document says what may import what: that rule wins over the manifests.
- Where it says there are too many packages for one diagram, draw their folders, one box each.
- For projects without manifests, as Nx has them, draw them by the rule that sets their boundaries.
- Write one sentence above it on what an arrow means. On a refresh, run the script again and carry over what changed; a diagram somebody drew
  by hand stays theirs.
- One package: no diagram, and no placeholder for it.

**The stack summary** says what runs, short and concrete: versions, names, one line each.

```markdown
### Data

| Item | Status | Note | Ref |
| --- | --- | --- | --- |
| PostgreSQL 17 | current | | compose.yaml |
| Kysely | planned | Replaces the hand-written queries | ACME-M2.5 |
```

- `Status` is `current` or `planned`; `planned` is a decided replacement or addition, never a wish, and its `Ref` is an open phase (or its milestone) in `ROADMAP.md`.
- `Note` is for a caveat, or what replaces the row. Write a literal pipe as `\|`.
- `Ref` is `§<n>` (a section of the same file), a roadmap id, a path that exists, or empty.
- When a migration lands, the old row goes, the new one is `current`, and its `Ref` names the completed phase or a path.

**Planned migrations** name the open phases that change the architecture, a bullet each, with a link and nothing more: goal, scope and order are in `ROADMAP.md`. The bullet goes when the phase ships. A phase that changes no architecture is not listed.

```markdown
- **ACME-M2.5 Typed queries** — [ROADMAP.md](ROADMAP.md#acme-m25-typed-queries)
```

**`ROADMAP.md`** (`templates/ROADMAP.md`): open phases from specs and plans in an active
state (`draft`, `under-review`, `approved`), from a README or docs section listing planned work, and from a roadmap in
another shape (a wish with no spec, plan or recorded decision to build it is a TODO entry, not a phase), moved into the format, each phase's `Goal` in the repository's own words, its spec and plan named. Nothing found: no milestone,
and the template's placeholder under Sequence, its reason saying where you looked; the check fails a roadmap
with no open milestone and no such placeholder, and a placeholder beside a Sequence that lists phases. Repository
files only: no issue tracker or other outside source. The `roadmap` skill has the format, and owns it from then on.

**`FEATURES.md`** (`templates/FEATURES.md`): what the product does for the people who use it, one `## <Feature>`
section each with a paragraph, `Where` (the paths that implement it) and `Status` (`shipped`, `partial`, or a
roadmap id when it is planned). Read the routes, the entry points, the exports, the commands and the README's own
list, then write each paragraph in the feature's voice: why it exists and what using it is like, from the side of the people who use it, with no paths,
code names, storage, formats or exit codes in the prose. Those belong in the README; `Where` holds the paths. Run
`scripts/find-voice-signs.mjs` and fix what it flags in what you wrote.

**The README is technical.** This skill does not write it, but reads it for every document: how the product works,
runs, builds and is tested. Where a README section tells features from the user's side, as a pitch, or retells the
catalogue, say so in your report; the README's owner rewrites it. **With a feature catalogue** (one markdown file per feature, which Workspace Wayfinder's Features area keeps), the catalogue is the source of truth: `FEATURES.md` is a table of its files (each
feature's title, its summary and a link to its catalogue file), never a second catalogue. A library's features are
what a consumer can do with it; a tool's, its commands.

**`TODO.md`** (`templates/TODO.md`): from an existing TODO file or a README section of that
kind, moved into the format with its wording and its numbers, each entry's id the prefix and its number (`<P>-4`),
by step 2's rules, and from known problems and limits in what exists today: the README's caveats, issue notes in docs, failing or
skipped checks, and limits stated in code comments. Each of those is an entry of kind `bug` with its `Workaround`, saying what goes wrong and
when. `TODO` and `FIXME` comments in code are not copied in.
Nothing found: the template as it is, its header and its placeholder, the reason saying where you looked; with
entries, no placeholder (the check refuses one beside an entry). The `todo` skill has the format, and owns it from then on.

**`COMPLETED.md`** (`templates/COMPLETED.md`): the log. A row for each spec or plan already `implemented` that has an item, with its
date, and for each item an older list says is done or dropped, in the order they were closed. Nothing found: the template as it is, its table
empty. It needs no placeholder: an empty log says that nothing is closed.

**`SETUP.md`** (`templates/SETUP.md`): **Requirements** (runtime and its version from `engines`, `.nvmrc` or
`.tool-versions`; the package manager from `packageManager`; services such as a database or Docker; the platform
where it matters), **Install**, **Configure** (environment files and their variables, by name, never a value;
ports), **Run**, **Test**, **Build**, **Release** (how a version is cut and published or deployed). Each command
exactly as the repository runs it. Where the README already gives a step in full, link it rather than copy it.

## Instructions for agents

They are not in the set, but the set is only used when they point to it. `AGENTS.md`, at the root, holds them: what the repository is in a line, links to the documents, and the rules that differ from the skills' own. A `CLAUDE.md` holds one line, `@AGENTS.md`. Where a repository has both with text of their own, or a `REPOSITORY.md` beside this skill, `todo`, `roadmap` or `spec-and-plan`, say so and propose the move; make it when the user agrees.

Workspace Wayfinder's own check (`pnpm -C <workspace folder> check`) is not added to a repository's CI unless its owner asks.

## Common Mistakes

| Mistake | Fix |
|---|---|
| Inventing a feature, a phase or a known problem to fill a document | A placeholder that says what was looked for |
| A placeholder beside real content for the same section | Replace the placeholder with the content |
| Copying the README into `SETUP.md` or `ABOUT.md` | Summarise and link the README's section |
| Copying each skill's `description` into `SKILLS.md` | One short sentence on what it does, written fresh |
| Listing the kit's installed skills as the repository's own | Under "Wayfinder skills collection", apart — except in the kit's own repository |
| Listing a vendor's or the user's skills | Leave them out; `list-skills.mjs` names them |
| A second feature catalogue in `FEATURES.md` beside a feature catalogue | A table of the catalogue's files |
| A `FEATURES.md` section in the code's voice (paths, function names, storage, exit codes in its paragraph) | Write it from the user's side; the paths go in `Where`, the detail in the README |
| Rewriting older lists by hand | `check-process.mjs --move`: it loses no id and no text |
| Moving a document with a plain copy | `git mv`, then update every link to it |
| Goal, scope or order under Planned migrations | A bullet that names and links the phase |
| Bumping `Reviewed:` on a document that nobody read | Only a document written, changed, or read whole against the repository gets today |
