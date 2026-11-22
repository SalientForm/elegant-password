/**
 * The hooks of Elegant Passwords for the Workspace Wayfinder checks, named by the root package.json `wayfinder.hooks`: what the
 * checks cannot read for themselves from the product's code. Each hook receives { settings, repoRoot, readRepo, exists }.
 *
 * The web app has no router library: src/App.tsx switches between its three pages on the location hash (`#/`,
 * `#/scoring`, `#/fun`), from its `PAGES` list, which is also the header's navigation. Both hooks read that list.
 */

const APP = 'src/App.tsx';

/** The `PAGES` entries of src/App.tsx: `{ id: 'main', href: '#/', label: 'Passwords' }`, in order. */
function pages(readRepo) {
  const source = readRepo(APP);
  const list = source.match(/const PAGES[^=]*=\s*\[([\s\S]*?)\];/);
  if (!list) throw new Error(`${APP}: no PAGES list found`);
  const entries = [...list[1].matchAll(/\{\s*id:\s*'([^']+)',\s*href:\s*'#([^']*)',\s*label:\s*'([^']+)'\s*\}/g)];
  if (entries.length === 0) throw new Error(`${APP}: the PAGES list has no entry the hooks can read`);
  return entries.map(([, id, path, label]) => ({ id, path, label }));
}

/**
 * The product's routes: each page's hash path as an absolute path (`#/scoring` → `/scoring`). The navigation is the same
 * list, so the sidebar is the same paths.
 */
export function productRoutes({ readRepo }) {
  const paths = pages(readRepo).map((page) => page.path);
  return { routes: paths, sidebar: paths, source: APP, sidebarSource: APP };
}

/** The product's navigation labels, which some Platform Docs page should mention: the three pages' links. */
export function navLabels({ readRepo }) {
  return pages(readRepo).map((page) => page.label);
}
