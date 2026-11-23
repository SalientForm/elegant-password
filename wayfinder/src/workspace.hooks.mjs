/**
 * The hooks of Elegant Passwords for the Workspace Wayfinder checks, named by the root package.json `wayfinder.hooks`: what the
 * checks cannot read for themselves from the product's code. Each hook receives { settings, repoRoot, readRepo, exists }.
 *
 * The product has no router library: src/App.tsx holds its pages in one `PAGES` array, each with a hash link
 * (`#/scoring`) and the label of its header tab, and switches on `window.location.hash`. Both hooks read that array.
 */

const APP = 'src/App.tsx';

/** The `PAGES` entries of src/App.tsx: `{ href: '#/…', label: '…' }`, in header order. */
function pages(readRepo) {
  const source = readRepo(APP);
  const block = /const PAGES[^=]*=\s*\[([\s\S]*?)\];/.exec(source);
  if (!block) throw new Error(`${APP}: no PAGES array found; update wayfinder/src/workspace.hooks.mjs to read the pages`);
  const entries = [...block[1].matchAll(/href:\s*'([^']+)',\s*label:\s*'([^']+)'/g)].map(([, href, label]) => ({ href, label }));
  if (entries.length === 0) throw new Error(`${APP}: PAGES has no { href, label } entry the hooks file can read`);
  return entries;
}

/**
 * The product's routes and its navigation's paths: each page's hash path (`#/scoring` → `/scoring`). Every page is a
 * header tab, so the navigation is the same list.
 */
export function productRoutes({ readRepo }) {
  const paths = pages(readRepo).map(({ href }) => href.replace(/^#/, ''));
  return { routes: paths, sidebar: paths, source: APP, sidebarSource: APP };
}

/** The product's navigation labels, the header's tabs, which some Platform Docs page should mention. */
export function navLabels({ readRepo }) {
  return pages(readRepo).map(({ label }) => label);
}
