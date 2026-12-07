/**
 * The hooks of Elegant Passwords for the Workspace Wayfinder checks, named by the root package.json `wayfinder.hooks`:
 * what the checks cannot read for themselves from the product's code. Each hook receives
 * { settings, repoRoot, readRepo, exists }.
 *
 * The app has no router library: its three pages are hash links in src/App.tsx (`PAGES`, `#/`, `#/scoring`, `#/fun`),
 * and the Passwords page's three columns (`COLUMNS`) are the phone bar's tabs. Both lists are read from that file.
 */

const APP = 'src/App.tsx';

/** The `[ … ]` literal assigned to `const <name>` in `source`, or a failure naming it. */
function literal(source, name) {
  const match = new RegExp(`const ${name}\\b[^=]*=\\s*\\[([\\s\\S]*?)\\n\\];`).exec(source);
  if (!match) throw new Error(`workspace.hooks: ${APP} has no const ${name} = [ … ]; the reader needs updating`);
  return match[1];
}

/** `{ href, label }` of each page in `PAGES`, in navigation order. */
function pages(readRepo) {
  return [...literal(readRepo(APP), 'PAGES').matchAll(/href:\s*'([^']+)',\s*label:\s*'([^']+)'/g)].map(([, href, label]) => ({
    href,
    label,
  }));
}

/** A hash link as a route: `#/` is `/`, `#/scoring` is `/scoring`. */
const route = (href) => href.replace(/^#/, '') || '/';

/** The product's routes and its navigation's paths: every page is in the header navigation. */
export function productRoutes({ readRepo }) {
  const paths = pages(readRepo).map((p) => route(p.href));
  return { routes: paths, sidebar: paths, source: APP, sidebarSource: APP };
}

/** The navigation labels some Platform Docs page should mention: the pages, then the Passwords page's columns. */
export function navLabels({ readRepo }) {
  const source = readRepo(APP);
  const columns = [...literal(source, 'COLUMNS').matchAll(/label:\s*'([^']+)'/g)].map(([, label]) => label);
  return [...pages(readRepo).map((p) => p.label), ...columns];
}
