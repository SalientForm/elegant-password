// The core's one way to its data: the catalogue (src/catalog) a front end
// installed at startup. The core never loads one on its own: the web app
// (src/main.tsx), tep (src/cli/main.ts, from bin.ts) and the tests' setup
// file (src/test.setup.ts) install it before anything is made. A caller
// that installs none, such as a package user who imports one function, gets
// the bundled English catalogue. The web app installs `bundledWeb()`: the
// bundled one with the web app's own messages (src/catalog/web.ts).
//
// A table built from the data (a key map, a pool, a rank list) goes through
// `derived`, never a module-level constant: a constant is computed when its
// module is imported, before any startup code runs, and would keep the
// catalogue of that moment. `derived` builds it on first use and keeps it
// for the catalogue it was built from, so installing another rebuilds it.

import { bundled } from '../catalog/load';
import type { Catalog } from '../catalog/schema';

export { bundled, BUNDLED_PARTS, CatalogError, loadCatalog, type CatalogParts, type CatalogProblem, type PartFiles } from '../catalog/load';
export { bundledWeb, WEB_PARTS } from '../catalog/web';
export type { Catalog } from '../catalog/schema';

let installed: Catalog | undefined;

/** Install a catalogue (from `loadCatalog` or `bundled`): from now on the core reads it, and derived tables follow it. */
export function useCatalog(c: Catalog): void {
  installed = c;
}

/** The installed catalogue, or the bundled one when none was installed. */
export function catalog(): Catalog {
  return installed ?? bundled();
}

/**
 * The limits and work budgets (shared/limits.json), read often enough to
 * have an accessor of their own: `limits().maxLength`.
 */
export const limits = () => (installed ?? bundled()).shared.limits;

/** Tables built so far, by catalogue, then by key. A catalogue no longer installed or held takes its tables with it. */
const tables = new WeakMap<Catalog, Map<string, unknown>>();
/** The last catalogue a table was asked of, and its tables: the core asks in tight loops, nearly always of the same one. */
let last: { catalog: Catalog; built: Map<string, unknown> } | undefined;

/**
 * A table built from the installed catalogue, built once for each
 * catalogue. `key` names it across the whole core ("keyboard.keys"), so
 * two tables never share one.
 */
export function derived<T>(key: string, build: (c: Catalog) => T): T {
  const c = installed ?? bundled();
  if (last?.catalog !== c) {
    let built = tables.get(c);
    if (!built) tables.set(c, (built = new Map()));
    last = { catalog: c, built };
  }
  const { built } = last;
  let table = built.get(key);
  if (table === undefined && !built.has(key)) built.set(key, (table = build(c)));
  return table as T;
}
