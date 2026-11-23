/**
 * The hooks of Elegant Passwords for the Workspace Wayfinder checks, named by the root package.json `wayfinder.hooks`:
 * what the checks cannot read for themselves from the product's code. Each hook receives
 * { settings, repoRoot, readRepo, exists }.
 *
 * The app has no router: src/App.tsx picks one of three pages from the location hash (`#/`, `#/scoring`, `#/fun`), from
 * its PAGES list, which is also the header's navigation (the desktop nav and the phone menu). On a phone the main page's
 * three columns fold into a bar of tabs, from its COLUMNS list. Both lists are read here, so a page or column added to
 * either reaches the checks without a change to this file.
 */

const APP = 'src/App.tsx';

/** The `{ … }` entries of `const NAME … = [ … ];` in the app, as objects of their quoted string fields. */
function readList(source, name) {
  const list = new RegExp(`const ${name}\\b[^=]*=\\s*\\[([\\s\\S]*?)\\];`).exec(source);
  if (!list) throw new Error(`${APP}: no ${name} list (workspace.hooks.mjs reads the app's pages and columns from it)`);
  return [...list[1].matchAll(/\{([^}]*)\}/g)].map((entry) =>
    Object.fromEntries([...entry[1].matchAll(/(\w+):\s*'([^']*)'/g)].map((field) => [field[1], field[2]]))
  );
}

/** A page's hash link (`#/scoring`) as the route path it stands for (`/scoring`). */
const routeOf = (href) => href.replace(/^#/, '') || '/';

/** The product's pages, each a hash route; the navigation links to every one of them. */
export function productRoutes({ readRepo }) {
  const paths = readList(readRepo(APP), 'PAGES').map((page) => routeOf(page.href));
  return { routes: paths, sidebar: paths, source: APP, sidebarSource: APP };
}

/** The labels of the pages' navigation and of the phone's column bar, which some Platform Docs page should mention. */
export function navLabels({ readRepo }) {
  const source = readRepo(APP);
  return [...readList(source, 'PAGES'), ...readList(source, 'COLUMNS')].map((entry) => entry.label);
}
