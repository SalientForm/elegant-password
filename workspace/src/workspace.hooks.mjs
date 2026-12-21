/**
 * The hooks of Elegant Passwords for the Workspace Wayfinder checks, named by the root package.json `wayfinder.hooks`:
 * what the checks cannot read for themselves from the product's code. Each hook receives
 * { settings, repoRoot, readRepo, exists }.
 *
 * The app has no router library: its three pages are hash links in src/pages.ts (`PAGES`, `#/`, `#/scoring`, `#/fun`),
 * and the Passwords page's three columns (`COLUMNS`, src/components/columns.ts) are the phone bar's tabs. Their labels
 * are the English catalogue's shell messages (`shell.page.<id>`, `shell.column.<id>`).
 */

const PAGES = 'src/pages.ts';
const COLUMNS = 'src/components/columns.ts';
const MESSAGES = 'src/catalog/languages/en/messages/shell.json';

/** A label of the web app, by its key in shell.json, or a failure naming it. */
function label(readRepo, key) {
  const text = JSON.parse(readRepo(MESSAGES))[key];
  if (typeof text !== 'string') throw new Error(`workspace.hooks: ${MESSAGES} has no ${key}; the reader needs updating`);
  return text;
}

/** The `[ … ]` literal assigned to `const <name>` in a file, or a failure naming it. */
function literal(readRepo, file, name) {
  const source = readRepo(file);
  const match = new RegExp(`const ${name}\\b[^=]*=\\s*\\[([\\s\\S]*?)\\n\\];`).exec(source);
  if (!match) throw new Error(`workspace.hooks: ${file} has no const ${name} = [ … ]; the reader needs updating`);
  return match[1];
}

/** `{ href, label }` of each page in `PAGES`, in navigation order. */
function pages(readRepo) {
  return [...literal(readRepo, PAGES, 'PAGES').matchAll(/id:\s*'([^']+)',\s*href:\s*'([^']+)'/g)].map(([, id, href]) => ({
    href,
    label: label(readRepo, `page.${id}`),
  }));
}

/** A hash link as a route: `#/` is `/`, `#/scoring` is `/scoring`. */
const route = (href) => href.replace(/^#/, '') || '/';

/** The product's routes and its navigation's paths: every page is in the header navigation. */
export function productRoutes({ readRepo }) {
  const paths = pages(readRepo).map((p) => route(p.href));
  return { routes: paths, sidebar: paths, source: PAGES, sidebarSource: PAGES };
}

/** The navigation labels some Platform Docs page should mention: the pages, then the Passwords page's columns. */
export function navLabels({ readRepo }) {
  const columns = [...literal(readRepo, COLUMNS, 'COLUMNS').matchAll(/id:\s*'([^']+)'/g)].map(([, id]) => label(readRepo, `column.${id}`));
  return [...pages(readRepo).map((p) => p.label), ...columns];
}
