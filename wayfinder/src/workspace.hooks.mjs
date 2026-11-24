/**
 * The hooks of Elegant Passwords for the Workspace Wayfinder checks, named by the root package.json `wayfinder.hooks`: what the
 * checks cannot read for themselves from the product's code. Each hook receives { settings, repoRoot, readRepo, exists }.
 *
 * The product has no router library: src/App.tsx picks its page from the URL's hash (`#/`, `#/scoring`, `#/fun`) and
 * lists the pages once, in its PAGES array, which the page links in the header render. The hooks read that array.
 */

const APP = 'src/App.tsx';

/** The entries of an `const NAME: … = [ { id: '…', …, label: '…' }, … ];` array in src/App.tsx, as objects of strings. */
function entriesOf(source, name) {
  const block = source.match(new RegExp(`const ${name}\\b[^=]*=\\s*\\[([\\s\\S]*?)\\];`));
  if (!block) throw new Error(`${APP}: no ${name} array found; update wayfinder/src/workspace.hooks.mjs to read the product's pages`);
  return [...block[1].matchAll(/\{([^}]*)\}/g)].map(([, body]) =>
    Object.fromEntries([...body.matchAll(/(\w+):\s*'([^']*)'/g)].map(([, key, value]) => [key, value]))
  );
}

/**
 * The product's routes and its navigation: every page in PAGES, by its hash path (`#/scoring` is `/scoring`). The
 * header's page links are the navigation, and they link every page, so the two lists are the same.
 */
export function productRoutes({ readRepo }) {
  const paths = entriesOf(readRepo(APP), 'PAGES').map((page) => page.href.replace(/^#/, ''));
  return { routes: paths, sidebar: paths, source: APP };
}

/**
 * The product's navigation labels: the page links (Passwords, Scoring, Fun) and the three columns' tabs, which a narrow
 * screen shows in place of the columns (Options, Suggestions, Testing).
 */
export function navLabels({ readRepo }) {
  const source = readRepo(APP);
  return [...entriesOf(source, 'PAGES'), ...entriesOf(source, 'COLUMNS')].map((entry) => entry.label);
}
