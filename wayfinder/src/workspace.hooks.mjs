/**
 * The hooks of Elegant Passwords for the Workspace Wayfinder checks, named by the root package.json `wayfinder.hooks`:
 * what the checks cannot read for themselves from the product's code. Each hook receives
 * { settings, repoRoot, readRepo, exists }.
 *
 * The product has no router library: src/App.tsx switches between three pages on the URL hash (`#/`, `#/scoring`,
 * `#/fun`), listed once in its `PAGES` array, which is also the header's navigation. The reader below takes that array.
 */

const APP = 'src/App.tsx';

/** The `PAGES` entries of src/App.tsx: `{ id, href: '#/…', label }`, in navigation order. */
function pages(readRepo) {
  const source = readRepo(APP);
  const block = source.match(/const PAGES[^=]*=\s*\[([\s\S]*?)\];/);
  if (!block) throw new Error(`${APP}: no PAGES array found; update wayfinder/src/workspace.hooks.mjs to read the routes`);
  const entries = [...block[1].matchAll(/href:\s*'#(\/[^']*)',\s*label:\s*'([^']+)'/g)];
  if (entries.length === 0) throw new Error(`${APP}: PAGES lists no { href: '#/…', label } entry`);
  return entries.map(([, path, label]) => ({ path, label }));
}

/**
 * The product's routes, read from src/App.tsx: each hash page as its absolute path. Every page is in the header's
 * navigation, so the navigation's paths are the same list.
 */
export function productRoutes({ readRepo }) {
  const paths = pages(readRepo).map((page) => page.path);
  return { routes: paths, sidebar: paths, source: APP };
}

/** The navigation's labels (Passwords, Scoring, Fun), which some Platform Docs page should mention. */
export function navLabels({ readRepo }) {
  return pages(readRepo).map((page) => page.label);
}
