/**
 * The hooks of Elegant Passwords for the Workspace Wayfinder checks, named by the root package.json `wayfinder.hooks`:
 * what the checks cannot read for themselves from the product's code. Each hook receives
 * { settings, repoRoot, readRepo, exists }.
 *
 * The product has no router library: src/App.tsx reads the page from the location hash (`#/`, `#/scoring`, `#/fun`),
 * and its `PAGES` table is both the list of pages and the header's navigation (`PageLinks`, and the phone menu). So
 * one reader of that table gives the routes, the navigation's paths and its labels.
 */

const APP = 'src/App.tsx';

/** The `PAGES` table of src/App.tsx: each page's hash route as an absolute path, and its navigation label. */
function pages(readRepo) {
  const source = readRepo(APP);
  const table = source.match(/const PAGES[^=]*=\s*\[([\s\S]*?)\n\];/);
  if (!table) throw new Error(`${APP}: no PAGES table found; update wayfinder/src/workspace.hooks.mjs`);
  const rows = [...table[1].matchAll(/href:\s*'#(\/[^']*)',\s*label:\s*'([^']+)'/g)];
  if (rows.length === 0) throw new Error(`${APP}: the PAGES table has no { href: '#/…', label } rows`);
  return rows.map(([, path, label]) => ({ path, label }));
}

/** The product's routes and its navigation's paths: the same table, since every page has a navigation link. */
export function productRoutes({ readRepo }) {
  const paths = pages(readRepo).map((page) => page.path);
  return { routes: paths, sidebar: paths, source: APP, sidebarSource: APP };
}

/** The product's navigation labels, which some Platform Docs page should mention. */
export function navLabels({ readRepo }) {
  return pages(readRepo).map((page) => page.label);
}
