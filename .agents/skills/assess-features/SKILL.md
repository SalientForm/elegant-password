---
name: assess-features
description: Use when a feature, route, test file or E2E spec is added, renamed or removed, when a feature's technical README is missing or asked for, or when the Features area needs refreshing — the feature catalogue (one markdown file per feature), the technical READMEs beside its code, the product route mirror, the tests mapped to features and the Tests and Gaps pages of the workspace.
---

# Assess Features

Read `REPOSITORY.md` beside this file first, if it exists: it holds this repository's own rules for this skill, and they take precedence over the examples here. It keeps two things apart, each under its heading: `## Rules`, which hold until someone changes them, and `## Last run`, which each run writes again (what was chosen or left out, and why). A file without the headings gets them on the next run.

**GitHub first.** Before this skill writes or changes any file, run `wayfinder github` from the workspace folder's install: `pnpm --dir <folder> exec wayfinder github` at the repository's root, where `<folder>` is the workspace folder, which holds the config `wayfinder.config` names (in the kit's own repository `node bin/wayfinder.mjs github`; in a workspace the kit hosts, `node ../../bin/wayfinder.mjs github` from its folder). It checks that the GitHub CLI (gh) is installed, that `WAYFINDER_GH_USER` (in the environment, else the repository's `.env`) names the GitHub account this repository uses, that gh has a login for it, and that the account can read the repository. Which account a repository uses is never assumed. When the check fails, stop and show the user what it printed: ask them to fix it, or to say to skip it. Go on without it only when the user says to skip, and for this run only; a skip is never assumed, and never carried to another run. Read GitHub only through gh as that account (`GH_TOKEN="$(gh auth token --user <login>)" gh …`, the login the check printed; `ghRun` in the kit's `check/github.mjs` for a script), never with gh's default login, a token already in the environment, or another client.

**Where it runs.** Where the workspace folder is checked out: the main checkout, and not a worktree, whose folder is empty. The folder is a repository of its own (an install from before 0.9.0 has it as a plain folder): commit what this run writes in it there, on its `main` branch, and push it with `pnpm -C <workspace folder> exec wayfinder push`. That checks the changed files first and forces nothing; where it names files that both sides changed, the user says which stands. What this run writes in the repository's own files goes on a branch of the repository, and `pnpm -C <workspace folder> exec wayfinder pointer`, run on that branch, takes the folder's new commit along. In both, commit it apart from other work, with `Wayfinder-Skill: assess-features` as a line of its own at the end of the message: About's Installed page lists what each skill changed in the repository from those lines.

## Overview
The feature catalogue lists every feature of the product, one markdown file each, told from its user's side (why it exists, what the user wants from it, what using it is like), with the routes it owns, the technical READMEs beside its code, the source files it claims and, through them, its tests. The Features area renders it (a Wayfinder module, `createFeaturesArea`, `src/features/` in the kit): an index, a page per feature with its unit and end-to-end tests by description, a Tests page and a Gaps page. What this skill needs to know about the repository comes from the workspace config (the file the root `package.json` `wayfinder.config` names); `REPOSITORY.md` gives this repository's values:

| Setting | Means |
| --- | --- |
| `areas.features.directory` | one `<id>.md` per feature, rendered at `/features/<id>`; the id is the file name, lowercase kebab, permanent (`gaps` and `tests` are reserved) |
| `areas.features.reviewedAt` | the catalogue's reviewed date, an ISO date shown in the nav; set only by this skill |
| `areas.features.sourceRoots` | directories (or globs of directories) of product code; Gaps lists the files under them that no feature claims; nothing fails on them |
| `areas.features.tests.include` | the test files inventoried, parsed at build time |
| `areas.features.tests.infrastructure` | test files no feature owns: the Tests page lists them under Infrastructure and the check does not count them unassigned |
| `areas.features.tests.playwright` | Playwright files that do not import `@playwright/test` themselves (they import a fixtures module) |
| `areas.features.coverage.summaries` | the `json-summary` coverage files, one per test project; the area sums them per feature over its `sources` files |
| `productRoutes` | the route mirror (`routes`, `sidebar`): the product's routes and sidebar paths; this skill owns it. A product without pages leaves it unset, and no feature then names a route |
| `areas.readme.sections` | the modules of the Readme Index, by path prefix: every README belongs to one, and none is empty |
| `areas.readme.suggested` | technical READMEs to write for code no feature covers: `{ path, reason }` each; an entry goes once its README is written |

**A feature is what a user of the product gets,** in words they would use: a page or a group of pages, a command, a background job whose result they see, what a library lets its caller do. It needs no page. Every one is in the catalogue: a feature is never left out for having no route, no README or no tests. A part of the code no user sees (a parser, a build step, a shared helper) is not a feature: it has a technical README and is on the Readme Index. `REPOSITORY.md` says what else counts, or does not. The dead-code findings stay in Audit (`assess-feature-audit`).

The hooks file (the root `package.json` `wayfinder.hooks`) may export `productRoutes(ctx)`, which reads the product's router and sidebar and returns `{ routes, sidebar?, source, sidebarSource? }`. With it the check compares the mirror with the router; without it the mirror is trusted, and the check's summary says so.

## On a placeholder area
When `areas.features` is `{ placeholder: { reason, toFill } }` (the onboarding writes one where the repository has nothing the area reads; `docs/formats.md`, "The document set", Placeholders), test first whether it can now be generated: whether the repository has code that does something for a user. It needs no routes and no test files. If not, leave the placeholder, and make its reason true if what was looked for has changed. If so, replace the placeholder with the settings in the table above, write the route mirror where the product has pages (`productRoutes` and the hooks file's `productRoutes` hook; the content collection covering it and the catalogue comes from `assess-workspace`'s proposal, run after), build the catalogue as the Workflow below says, and set `reviewedAt`, then rebuild the About manifest (`assess-workspace`'s `propose.mjs --write`): the app's wiring is the same for both forms, so nothing else changes. The First run below says how. Two parts may be placeholders in a generated area: `tests: { placeholder }` where the repository has no test files yet (the inventory parses them with the kit's own parser, whatever TypeScript the repository uses), and the coverage, which the kit shows as a placeholder while `coverage` is unset (a `json-summary` coverage report fills it). The check passes on a placeholder area and prints it after its OK line.

## First run
On a repository whose Features area is new (the onboarding's first runs, `wayfinder-onboard` §4, or a placeholder this skill can now fill), the area is built in two parts. An existing route mirror is derived: it is written afresh. A feature file that is there already is updated in place: a section as an earlier run of this skill wrote it (`documents.json` in the workspace folder lists those) is written afresh, and every other is a person's, whose facts stay (`docs/formats.md`, "What an install keeps"). The file of a feature that is gone is moved to `docs/to-review/<its path>` where a person wrote any of it, and deleted otherwise.

**Settings.** Run `node .agents/skills/assess-features/scripts/propose.mjs`. It reads the test runners' configs as text (Vitest's and Vite's `test.include`, Vitest's default where a config names none, Playwright's `testDir`, `node --test` globs in the scripts) and proposes, with where it read each:

| Setting | Proposed from |
| --- | --- |
| `tests.include` | the runners' globs that match a test file (one that matches none is listed, and left out) |
| `tests.playwright` | the Playwright tests that import a fixtures module rather than `@playwright/test` |
| `coverage.summaries` | each Vitest config whose coverage reporters name `json-summary`, at its `reportsDirectory`; none, and the coverage stays the kit's placeholder |
| `sourceRoots` | each package's `src` directory with code outside its tests |
| `productRoutes` | the mirror's path, beside the About manifest |

Write them into `areas.features` (replacing the placeholder) as proposed. Then judge, and record in this skill's `REPOSITORY.md` under the table the script printed: `sourceRoots` narrowed to the product's pages and the libraries they import where a package holds more (tooling, a design system); `tests.infrastructure`, the tests of tooling, the platform and shared code, one glob per reason.

**Registry.** A product without pages has no mirror: leave the hook and `productRoutes` out, and go on to the catalogue. Otherwise the route mirror is built, never written, from what the hooks file's `productRoutes` hook returns. Where there is no hook, the proposal names each router it found (React Router, TanStack Router, Next.js, Angular) with the pages the kit's reader finds there, and prints the hook to paste: check those pages against the product, and add `sidebar`, the navigation's paths, read from the navigation's own code. Where it says a router was not read, it names the line that stopped it: a list worked out in code, say. Write the routes there out in the product only if its people want that; otherwise the hook is a reader of the repository's own (of another router's table, or, for a product without a router library, of its own list of pages, each written as a path, `/scoring` for a hash route `#/scoring`). With the hook written, `propose.mjs --write` writes the mirror, and the check compares the two from then on. Where the product has pages, do this first. Then the catalogue: one file per feature, a feature being a route or a group of routes a reader would name as one thing, with the sidebar's label as its title where it has one, and one file per feature without a route (a command, a background job, what a library offers, a parked library, planned work on the roadmap). Read the commands, the entry points and the exports for these, and an existing `FEATURES.md`. Claim each feature's page and the files it imports in `sources`, map every test (Tests, below), name or write each one's technical README (below), and set `reviewedAt`. Run the check until it prints its OK line, then open `/features/gaps`: every unclaimed file is claimed or explained. Then record what this skill wrote: `pnpm --dir <workspace folder> exec wayfinder documents --wrote <file>…` (in the kit's own repository `node bin/wayfinder.mjs documents --wrote <file>…`), paths from the repository's root. Do so after every run that writes a feature file, and commit the files people changed before a run starts.


```markdown
---
title: Order detail
status: live
summary: One sentence, shown on the index.
routes: [/orders/:orderId]
sources: [src/pages/order-detail*, src/api/routes/orders.ts]
readmes: [src/pages/README.md]
platformDoc: docs/platform/20-orders.md#the-order-page
specs: [docs/specs/2026-03-01-order-detail-design.md]
roadmap: [ACME-M-1-g2v6tnk-k7q4mzt]
reviewed: 2026-12-30
---

What the feature is for its user, in a sentence or two.

## Why it exists

The problem the user has without it, and why the product solves it this way.

## What the user wants from it

- One want per item, in the user's words.

## What using it is like

What the user sees and does, and what happens, from their side.
```

- **Keys** (type `Feature` in the kit's `check/features.d.mts`; any other key fails): `title`, `status`, `summary` and `sources` are required, except that a `planned` feature has no `sources`. `routes`, `tests`, `readmes`, `platformDoc`, `specs`, `roadmap` and `reviewed` are optional.
- **Lists** are written inline, `[a, b]`: one line, comma-separated. The front matter is YAML, so an item with a brace, `: ` or `#` is quoted (`['src/{a,b}.ts', src/c.ts]`): an unquoted `{a,b}` glob fails to load (`docs/formats.md`, the front-matter rule).
- **`status`**: `live` is a route with a sidebar item or in-app link, or a feature without a route that its users reach another way (a command line, a background job); `partial` is a route or sidebar item without its counterpart; `parked` is a library nothing imports; `planned` is roadmap work with no route yet.
- **`routes`**: written exactly as in the mirror (`:param`). Every mirror route belongs to exactly one feature.
- **`sources`**: repository-relative globs (`**`, `*`, `?`, `{a,b}`; no `!`, no `[…]`). Name the route's page, the feature's library files and the API handlers it calls. Where one library serves several features, name the files that are this feature's by their names (`src/lib/scoring*`), not `src/**`; no import list is traced. A file several features use (a barrel, shared data) goes in each. Use `page.*` rather than `page*` when another page shares the prefix (`orders*` also matches `orders-export.tsx`).
- **API handlers**: when `areas.api.registry` is configured, for every registry row, the feature owning each of its `pages` names its `handler` in `sources`. The check fails otherwise, so a new endpoint from `assess-api` means a change here.
- **`readmes`**: the technical READMEs beside the feature's code, one or more (Technical READMEs, below). Each exists, is named `README.md` and is on the Readme Index. One README may serve several features. Without any, the feature's page shows a warning, the Readme Index lists the README to write, and the check prints `no README: <path> (<features>)`; nothing fails.
- **`platformDoc`**: a Platform Docs file (under `areas['platform-docs'].directory`), optionally with `#anchor`, where the anchor is a `##` or `###` heading's slug.
- **`roadmap`**: the ids of the milestones, phases and TODO entries about the feature, open or in the log (`areas.audit.roadmap`, `todo`, `completed`; the format is the kit's `docs/formats.md`). Each leads from the feature's page to what asked for the item and what carried it, so name every item that made or changed the feature.
- **`reviewed`**: the day the page was last read against the product, `YYYY-MM-DD`, not after today. Set it when you have read the whole page against the code, also where nothing had to change; an edit of one line is no review. Audit's Understanding page counts the code's commits from it, and without it from the file's last change.
- **`tests`**: extra test globs, for a test that sits beside no file the feature's `sources` claim (one test file covering two components under other names).
- **Body: the user's side** (the kit's `docs/formats.md`, "The document set", Each document in its own voice). No `#` title (the page header shows it). A first paragraph saying what the feature is for its user, then `## Why it exists`, `## What the user wants from it` and `## What using it is like`, in that order. Write the business motivation, wholly from the user's experience: the problem they have without it, what they want from it, what they see and do. Pages, buttons and commands the user types are theirs to name; files, functions, storage, formats and exit codes are not, and belong in the technical README beside the code (below). Present tense; read the code to be right, and do not invent behaviour. A `planned` feature says what the user will get, in the same sections.

## Technical READMEs

A feature file tells the user's side; the technical README beside its code tells the engineer's. Each feature with code names one or more in `readmes`, and this skill writes the ones that are missing.

**Which ones.** The check prints them: `no README: <path> (<features>)` for one to write, `unnamed README: <path> (<features>)` for one that is there and only has to be named. The path is the directory that holds most of the feature's source files; choose another where that is not the root of the feature, or its core. Features built in the same directory share one README. Code no feature covers and that an engineer would need explained has its README too: write it, or list it in `areas.readme.suggested` with one sentence saying what it would explain.

**What it holds.** Read the code first, every file the README speaks of, and its tests. Its readers are engineers who will change this code, so it is technical, and it never says why a user would want the feature: that is the feature file's.

- `# <the part's name>`, then one paragraph: what this code does and what calls it. The Readme Index shows this paragraph. Between the two may stand `Reviewed: <yyyy-mm-dd>`, the day the README was last written, or read whole against its code and found right: Audit's Understanding page counts from it.
- **How it works**: the path of one request, render or run through the files, in order, and the decisions that are not plain from the code, with why.
- **Files**: the entry point and each file a reader needs to find, one line each. Leave the obvious ones out.
- **Settings, formats, exit codes**: those this code reads or writes, or a link to where they are written down.
- **Tests**: where they are, the command that runs these alone, and what they need.
- **Limits**: what it does not do, and what breaks if it is changed carelessly.

Leave out a section with nothing to say. Write what the code does today, in the present tense and in plain words; invent nothing, and say where you could not tell. Link another document rather than repeat it. Two pages is long.

**One README**, step by step:

1. Write it, or, where one is there, read it against the code and correct what is wrong, keeping what its authors explained.
2. Name it in `readmes` of every feature it serves.
3. Make sure the Readme Index shows it: the collection `areas.readme.collection` names covers the path, and a section of `areas.readme.sections` holds it (add a module where none fits). Remove its entry from `areas.readme.suggested`.
4. Run the check script. Its lines for this README are gone.

**Several at once.** Give each README a subagent of its own, all started together where the agent can, and no more at once than it allows. Each gets one path, its features' files and "What it holds" above, writes that one README and changes nothing else. When they are done, read each README, then do steps 2 to 4 yourself, once for all: the feature files, the config and the check are shared, and two writers would overwrite each other. Without subagents, write them one after the other.

## Tests

The workspace reads every test file statically (the kit's `check/test-inventory.mjs`, the TypeScript parser, no test run): describe path, title, line, `skip`/`only`/`todo`/`fixme`, `each` and loops, and Playwright tags. Each test is mapped (`testOwnership` in the kit's `check/features.mjs`):

- **A unit test** (Vitest, or `node:test` in `.mjs` specs) belongs to the features whose `sources` or `tests` globs match its file or the file it tests: `routes/orders.test.ts` tests `routes/orders.ts`. A test beside claimed code needs nothing.
- **An end-to-end test** (Playwright) belongs to the features its tags name. Tag the describe, or the test: `test.describe('Placing an order', { tag: '@feature:checkout' }, () => …)`, a list for several. An untagged one falls back to path ownership, which an E2E spec rarely has.
- **Otherwise** it is unassigned and the check fails, unless its file matches `tests.infrastructure`. Only tooling, the platform and shared code belong there; a feature's test claims the feature's code instead.

**Coverage** is read, never written, by this skill: run the tests with coverage (the repository's coverage command (a `package.json` script, or the one `REPOSITORY.md` names)), and the area sums lines, statements, branches and functions per feature over the files its `sources` match, from the summaries `coverage.summaries` finds. A feature's E2E figure is the routes its tagged tests open with `page.goto` (directly, in a `beforeEach`, or in a same-file helper). Coverage fails nothing; a file "not in any coverage summary" sits in a library with no test project measuring it. Every test project keeps the same coverage block (writing a `json-summary` where `coverage.summaries` finds it); a new project gets it too. The summaries are on one machine, and git ignores them. To keep what a run measured where everyone reads it, record it: `pnpm -C <workspace folder> exec wayfinder export --coverage` after the run (in the kit's own repository `node bin/wayfinder.mjs export --coverage`) writes `generated/coverage.md` in the workspace folder, dated, and each feature's exported page then has its figure. The same command adds each feature's lines to `generated/coverage-history.md`. Do it when the user asks for coverage, not on every run: a record does not go out of date by itself. Where the repository makes an instrumented build and collects coverage under its end-to-end tests, name those summaries in `coverage.endToEnd`; they are shown apart.

**Results and trust.** Two more records say how the tests did and how much a pass is worth; make them when the user asks for either:

- `wayfinder export --results` takes each test's result from the last finished CI run. It needs `tests.results: { workflow, artifacts }`, and a workflow that keeps its reports (JUnit's XML or Playwright's JSON) as artifacts, with `if: ${{ !cancelled() }}`, so that a failed run has them too. Where the workflow keeps none, say so and propose the step; change CI only when the user agrees.
- `wayfinder export --history` reads from git who wrote each test file, whether before its code, and how it changed since. It also records which documents the code has run ahead of, for Audit's Understanding page.
- `tests.results.hidden` names the artifacts of a suite that the agent which writes the code never sees. Never read or quote those tests, and never look for them: they measure your own work.

Titles are the documentation: a top-level `describe` names the unit or the feature, a test title is a present-tense sentence about behaviour ("overdue tile filters the list"), never "should …", never empty, never repeated within its describe.

## Workflow
1. `node .agents/skills/assess-features/scripts/check-feature-catalogue.mjs`. It runs `runCheck('features')` over the kit's `check/run.mjs`; the catalogue and test rules are the kit's `check/feature-catalogue.mjs`, which shares its builder, glob matcher, test inventory and ownership with the workspace. Fix every line: an `unassigned:` line names a test file no feature owns.
2. Read the product surface: the router and the sidebar (the hooks file's `productRoutes` names them as `source` and `sidebarSource`; `REPOSITORY.md` otherwise), the page components and the libraries they import, and, with `areas.api.registry`, its rows (`pages` → `handler`).
3. **A route was added, renamed or removed** → update the mirror (`routes`, and `sidebar` if the sidebar changed), then the feature that owns it: a new screen gets a new file, a renamed one keeps its id.
4. **A feature's code moved** → update its `sources`. Open `/features/gaps` on the workspace dev server: every file under "Source files no feature claims" should be claimed, or be something no feature owns (the 404 page, a test helper, a handler nothing calls). Say which in the change.
5. **A test file was added or moved** → it should land on a feature: claim the file it tests in that feature's `sources`, add a `tests` glob, or tag an E2E test `@feature:<id>`. List it under `tests.infrastructure` only when it tests tooling or shared code. Open `/features/tests` and check the Unassigned section is empty; Gaps' "Features with no tests" is reported, not failed.
6. **Prose**: check each claim against the page, as `assess-platform-docs` does for Platform Docs, and keep the two consistent. Then run `node .agents/skills/document-repo/scripts/find-voice-signs.mjs` and fix every sign it prints for a file you wrote: a missing or old section, a path, a code name or an exit code in the prose. Move the technical detail to the README beside the code rather than dropping it. A sign that is the user's own words (a command they type) stays. Then set the page's `reviewed`.
7. **READMEs**: write or name what the check lists as `no README` or `unnamed README` (Technical READMEs, above), for every feature this run added or changed; for all of them, when the run is a full refresh, the feature audit handed them over, or the user asks. A README whose code changed is read against it, and has today in its `Reviewed:` line then, also where nothing had to change.
8. Bump `areas.features.reviewedAt` in the workspace config, re-run the script, then run the workspace's check (`pnpm -C <workspace folder> check`) and whichever of lint, typecheck and tests the repository has (its root `package.json` scripts; a `REPOSITORY.md` beside this skill may add others). The workspace loads every feature at start-up and throws on a malformed file. Then open the area on the workspace dev server: `/features`, `/features/tests` and the pages you changed.

**Date rule:** The owning `reviewedAt` is the date the registry was actually last updated: a valid ISO date, not after today. It is not tied to git: set it on the day you make the change, and leave it alone when the change is committed, rebased or merged on a later day. Only the owning skill writes it. The mirror has no date of its own; it moves with `areas.features.reviewedAt`.

## Common Mistakes
| Mistake | Fix |
|---|---|
| Leaving out a feature because it has no page | It is a feature if a user gets something from it; only its `routes` are left out |
| A technical part no user sees, written as a feature | A README beside its code, and a module on the Readme Index |
| Several subagents editing the config or a shared feature file | Each writes its own README; the session makes the shared edits once |
| A route in two features, or in none | One owner per route; split the feature or move the route |
| `routes: /orders` without brackets | Every list is `[…]`, even with one item |
| A lib-wide `src/**` for a shared lib | Name the library's files that are this feature's |
| A feature file in the code's voice (paths, function names, storage, exit codes) | Write it from the user's side; the detail goes to the technical README beside the code |
| The old `What it does` and `Edges` sections | The three sections: `Why it exists`, `What the user wants from it`, `What using it is like` |
| Forgetting the API handler of a new endpoint | Add it to the `sources` of the feature owning each of the endpoint's pages |
| Updating the router without the mirror | The mirror (`productRoutes`) and the owning feature move together; with a `productRoutes` rule the check compares the mirror with the router |
| Writing an H1 | The header shows the title |
| Treating Gaps as failures | Unclaimed files are reported, not failed; claim them or leave them with a reason |
| Listing a feature's test under `tests.infrastructure` to silence the check | Claim the code it tests in the feature's `sources`, or add a `tests` glob |
| A new test project without the coverage block | Copy the block from any other project's test config, or its code reads "Not measured" |
| An E2E spec without a `@feature:` tag | Tag its describe (`{ tag: '@feature:<id>' }`); a typo in the id fails the check |
| A "should …" or repeated title | Present-tense behaviour, unique within its describe |
| Adding, renaming or removing a registry or setting without telling About | Run `assess-workspace`, whose `propose.mjs --write` rebuilds the About manifest from the config |
