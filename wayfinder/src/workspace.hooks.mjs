/**
 * The hooks of Elegant Passwords for the Workspace Wayfinder checks, named by the root package.json `wayfinder.hooks`:
 * what the checks cannot read for themselves from the product's code. Each hook receives
 * { settings, repoRoot, readRepo, exists }.
 *
 * The product has no router library: `src/App.tsx` picks its page from the location hash (`#/`, `#/scoring`, `#/fun`)
 * and lists the pages once, in `PAGES`, which both the desktop nav and the phone menu render. These hooks read that
 * list, so a page added there reaches the route mirror's check and the Platform Docs check.
 */

const APP = 'src/App.tsx';

/** The `PAGES` entries of src/App.tsx, in order: `{ href, label }`. */
function pages(readRepo) {
  const source = readRepo(APP);
  const list = source.match(/const PAGES[^=]*=\s*\[([\s\S]*?)\];/);
  if (!list) throw new Error(`${APP}: no PAGES list found (the workspace hooks read the product's pages from it)`);
  const entries = [...list[1].matchAll(/href:\s*'([^']+)',\s*label:\s*'([^']+)'/g)].map(([, href, label]) => ({ href, label }));
  if (entries.length === 0) throw new Error(`${APP}: PAGES lists no { href, label } entry`);
  return entries;
}

/** A hash link (`#/scoring`) as a route path (`/scoring`). */
const routeOf = (href) => href.replace(/^#/, '') || '/';

/** The product's routes and its navigation's paths: the same list, since every page has a link in the nav. */
export function productRoutes({ readRepo }) {
  const paths = pages(readRepo).map(({ href }) => routeOf(href));
  return { routes: paths, sidebar: paths, source: APP, sidebarSource: APP };
}

/** The product's navigation labels, which some Platform Docs page should mention. */
export function navLabels({ readRepo }) {
  return pages(readRepo).map(({ label }) => label);
}
