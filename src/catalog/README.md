# The catalogue

`src/catalog/` is the configuration library: the data the core reads, kept apart from the code that reads it. It is
plain JSON with a zod schema, so a second language or keyboard layout is a second folder of the same files, not a code
change wherever English or QWERTY is assumed. "Config" already means the user's settings (`tep.yml`, `src/lib/config/`),
which say *which* preset or swap a user chose; the catalogue says what the presets and swaps *are*.

The data moves in phase by phase (EP-M2.1, `docs/plans/2026-12-17-configuration-library-plan.md`). Today it holds the
skeleton: the schema, the loader and the three parts, with the language's locale and hooks and the layout's id.

## Parts

A catalogue is one of each kind of part, `{ shared, layout, language }`. The bundled one is `shared`, `us-qwerty` and
`en`.

| Folder | Holds | Files today |
| --- | --- | --- |
| `shared/` | Data that is the same in every language: limits, presets, scoring tables, measures | `limits.json` (empty) |
| `layouts/<id>/` | A keyboard layout | `layout.json`: its `id` |
| `languages/<code>/` | Words, grammar, swaps, the rules-text vocabulary and messages | `language.json`: `locale`, `hooks` |

## Files

- `schema.ts`: one zod schema per file, grouped by part, and the `Catalog` type. Every object is strict: a key the
  schema does not know is a mistake.
- `load.ts`:
  - `loadCatalog(parts)` checks each part's files with its schema, then the parts against each other, and returns the
    catalogue frozen;
  - a failure throws a `CatalogError` naming each problem's file and path (`languages/en/language.json at locale`);
  - `bundled()` is the English catalogue, built once.
- `load.test.ts`: the bundled catalogue passes; broken ones fail with their file and path.

## How it is read

- The core reads only through `src/lib/catalog.ts`:
  - `catalog()` is the installed catalogue, or the bundled one when none was installed;
  - `derived(key, build)` is a table built from it, once for each catalogue.
- Each entry point installs the catalogue with `useCatalog` before anything else:
  - the web app's `src/main.tsx`, which shows the error page when the check fails;
  - `tep`'s `main` (from `src/cli/bin.ts`), which exits with code 4;
  - the tests' `src/test.setup.ts`.
- A table built from the data is never a module-level constant: a constant is computed when its module is imported,
  before startup installs anything. It goes through `derived`, which also rebuilds it when another catalogue is
  installed.

## Rules

`src/boundaries.test.ts` holds them:

- the catalogue imports only itself (its files and its JSON) and `zod`;
- it names no browser or Node global;
- the front ends reach it only through `src/lib/catalog.ts`;
- in the browser bundle, `schema.ts` may take `zod`.

## Adding a language or a layout

Once the data has moved in: copy `languages/en/` (or `layouts/us-qwerty/`) to a folder of its own, translate or
re-map every file, and load it with `loadCatalog` in place of the bundled part. The schema checks each file; the
cross-checks in `load.ts` check the parts against each other. A language whose algorithms differ from English (the
two-letter shape, the rules-text reader) needs hooks of its own in `src/lib/language.ts`, named by `hooks`.
