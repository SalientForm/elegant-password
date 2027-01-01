---
name: assess-ui-gaps
description: 'Use when asked to find, record or refresh UI gaps: product UI built by hand, or fighting a shared component, that a new or extended shared component should replace — "find our UI gaps", "what should the component library have", "is this table a shared component" — after building or changing a feature with new UI, and after adding or extending a shared component. Works in any stack, with or without a component library.'
---

# UI gaps

A **UI gap** is a place where product code builds by hand what a shared component should give, or fights the shared one to get what it needs. The register, `docs/UI-GAPS.md`, holds each gap once, with what would close it. It is markdown; `scripts/ui-gaps.mjs`, beside this file, lists the files to read and checks the register. It needs Node and git, nothing else, and runs in a worktree.

Dead code is another matter, and no gap: this register holds components to add or extend, never code to delete. Good patterns worth copying are no gaps either.

The repository's own rules, in `AGENTS.md` or `CLAUDE.md`, win over this file.

## The register

```markdown
# UI gaps

Reviewed: 2026-01-31
Library: @acme/ui (libs/ui/src)
Scans: apps/web/src, libs/features

One or two sentences: what this is.

## Table exists but is barely used

- **Id:** table-adoption
- **Component:** Table
- **Status:** workaround
- **Spread:** 5 features and 4 app pages
- **Fix:** move the tables built by hand to Table; add a prop for the alignment of a head.
- **Evidence:**
  - `libs/features/financial/src/cost-table.tsx` (`/financial-ops`)
  - `apps/web/src/pages/logistics.tsx` (`/logistics`): and three more pages

What is missing, then how product code copes today.
```

- **`Library`** is the shared components: packages, folders or single files, or a package with its folder (`@acme/ui (libs/ui/src)`), with commas between, or `none`. Components the app shares between its own features belong here too. **`Scans`** is the folders of product code, or `—` where the repository has no user interface.
- **`Id`** is lowercase words joined with hyphens. It is unique and never changes.
- **`Component`** is the one the library exports that the gap is about, as it exports it (`HlmTable`, not `Table`), or `—` when none exists yet. With `Library: none` it is always `—`.
- **`Status`** is `workaround` where a shared component is there and product code overrides it, copies it or goes round it; `open` where nothing shared does the job, or where what does was simply not used; `planned` where a fix is on the roadmap or the TODO list, and the text names the entry.
- **`Spread`** is how far it reaches, in features, pages or files, counted and not guessed. Say which.
- **`Fix`** is one change: a component to add, or a variant, size, prop or slot to give one. Written so that somebody could start on it.
- **`Evidence`** is one file a line, the clearest first, with the product's page in brackets where there is one (`/#/orders` with hash routes; none for something on every page), and a note after a colon. Where no page shows the file, the note says so. Three to five say enough; `Spread` has the count.
- **The most worthwhile gap first:** the one that reaches furthest, and between two alike the one that hurts a user more, such as a control a keyboard cannot reach. A closed gap is deleted: git is the record.
- **With no gap,** the register holds one placeholder in place of the sections, which says what was read:

  ```markdown
  > **Not generated yet.** Read on 2026-01-31: 40 files of src, and every control comes from the library.
  > **To fill:** run assess-ui-gaps after the next feature with new UI.
  ```

  A repository without a user interface says that instead, with `Library: none` and `Scans: —`.

## Workflow

`<this skill>` is this file's folder.

1. **Check first:** `node <this skill>/scripts/ui-gaps.mjs`. Repair what it names before anything else. It passes where there is no register yet. Where a workspace's settings name another file for it (`uiGaps`), the register is that one: this file's `docs/UI-GAPS.md` then means it, and `missing:` on a first run only says that it is still to be written. A `docs/UI-GAPS.md` that the script calls a form of the repository's own is not yours to rewrite: ask the user whether to move it over, and then keep each of its entries.
2. **On the first run, settle the header.** `node <this skill>/scripts/ui-gaps.mjs --propose` says what product code takes its components from, by counting imports, and where the product code is. Read both as a proposal: leave out what is no product (a showcase of the library, a developer's tool), and name a library the script did not find. An app often has a few shared components beside its product code: name their files or their folder in `Library`. Then write the title, the header and the intro.
3. **Know the library before the product.** Read what it exports and the props, variants, sizes and slots of each component, and what it is built on. Many gaps are a missing variant and not a missing component, and a fix follows the way the library is already built. Read its own document of how to write a component, where it has one.
4. **List the places to read:** `node <this skill>/scripts/ui-gaps.mjs --find`; after feature work, `--find --since <the commit the branch started from>` first, for what the branch built. On a first run add `--all`, which lists every file and not the first ones. It begins with how many files use each component of the library: one that nothing uses, beside places that build the same by hand, is often the first gap. Then come four signals:

   | Signal | What it lists | What to ask of each |
   | --- | --- | --- |
   | Built by hand | native controls, roles and states no shared component stands behind | does the library have this? If so, why was it not used: not known, or something missing from it? |
   | Fighting a component | forced, reset or conditional styles on a shared component, styles that reach into one | which variant, size, prop or slot would make this unnecessary? |
   | Repeated patterns | the same markup, styling or words in two features or three files, and the same look put on a shared component again and again | is this one thing with a name, or only a common way to lay things out? |
   | Local copies | components named as a shared one, or round the same control | what does it do that the shared one cannot? |

   **It lists places and finds nothing by itself.** What it says it could not read (`NOT READ`), read yourself.
5. **Read the files.** Go through each signal's list, all of it on a first run, and open the files: what a line looks like in a list and what it is are often two things. Read a page's whole markup and not only the line named. The script reads markup, so it misses what only a reader sees: a button that needs to show it is selected, a header with a toggle that three pages build in three ways, two shared components that do one job. Look for those as you read. Without a library, begin with what repeats: a gap is then a component worth extracting.
6. **Count the spread.** Before writing a gap, search the whole of `Scans` for the same thing under other names and other markup.
7. **Reconcile with the register.** The same gap with new evidence: change its entry, never add a second. Closed since: delete it. Then add what is new.
8. **Check again,** and set `Reviewed:` to today. Then read each `Evidence` file once more against its text, and count each `Spread` again: gaps found late change the ones written early.
9. **Commit** what this skill wrote apart from other work, with `Wayfinder-Skill: assess-ui-gaps` as a line of its own at the end of the message: where the repository runs Workspace Wayfinder, its Installed page lists the change from that.

## What earns an entry

Write a gap where a shared component would now be used in **two places or more**, or where one place shows a hole in a component others use too. Two places are two files; the same thing three times in one large file counts as well, when it has a name. One thing that is one feature's own, with no sign of being wanted elsewhere, is not a gap, however much markup it takes.

| Not a gap | Because |
| --- | --- |
| a native element that carries the library's directive, class or look (`<button hlmBtn>`, `className={buttonVariants()}`) | that is the shared component |
| a list of layout classes that repeats (`flex items-center gap-2`) | it is a way to lay things out, and has no name of its own |
| a margin or a width on a shared component | where a component stands is its parent's business. A padding, a radius, a text size or a colour is the component's own, and so is the width of a dialog, a sheet or a popover: those are gaps when they repeat |
| a native `<table>` or `<input>` inside the library | the library is where they belong |
| a chart, a map, an editor or a canvas that one page has | one feature's own |
| a second library that a feature is moving away from | that is a migration: the TODO list |

One gap is one fix. Ten pages with a table built by hand are one gap; a table without sorting and a table without a sticky head are two when somebody would do them apart. A component that lacks two sizes needs one entry. A look the theme gets wrong everywhere is one gap too, and its fix is in the theme. Where the shared component exists and is good enough, the gap is that it is not used: say so in the title, name it in `Component`, and the fix is to move the places over.

## Mistakes to avoid

| Mistake | Instead |
| --- | --- |
| Writing a gap from the script's list | Open the file: the list is where to look |
| "Improve the Button" as a fix | the variant, size, prop or slot, by the name it would have |
| A second entry for a gap already there | new evidence on the first one |
| A spread taken from the script's count | search for the same thing under other names |
| Keeping a closed gap as done | delete it; git has it |
| Fixing the gap in the same change | the register alone, unless the user asked for the fix |

In a repository with Workspace Wayfinder's workspace, the page "UI gaps" under Audit shows the register.
