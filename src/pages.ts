// The app's pages: their links, and what each loads before it can show. The
// shell (src/App.tsx) has none of it: a page's code, the catalogue it reads
// and the catalogue's domains it needs are each chunks of their own, fetched
// at once and waited for behind the loading animation (components/Needs.tsx).

import { WEB_LOADERS, type WebDomain } from './catalog/webDomains';
import { catalogInstalled, domainsLoaded, loadDomains, useCatalog } from './lib/catalog';

export type Page = 'main' | 'scoring' | 'fun';
/** The pages, each named by its message (shell.page.<id>). */
export const PAGES: { id: Page; href: string }[] = [
  { id: 'main', href: '#/' },
  { id: 'scoring', href: '#/scoring' },
  { id: 'fun', href: '#/fun' },
];
export const pageFromHash = (): Page => PAGES.find((p) => p.href === window.location.hash)?.id ?? 'main';

/**
 * The catalogue's domains each page reads (src/lib/catalog.ts); the base and the web's messages come with the
 * catalogue (src/catalog/web.ts). The Passwords page scores every password against the
 * common passwords, reads a site's pasted rules and checks the stored settings as a configuration (whose problems are
 * a configuration's messages). It stays mounted behind the other pages, so its needs load on every first page. The
 * Scoring page states the common passwords' count and source; the Fun page's prompts state them, the rules-text
 * reader's figures, and tep's and a configuration's words.
 */
export const PAGE_NEEDS: Readonly<Record<Page, readonly WebDomain[]>> = {
  main: ['commonPasswords', 'ruleText', 'messages.config'],
  scoring: ['messages.scoringPage', 'commonPasswords'],
  fun: ['messages.prompts', 'messages.cli', 'messages.config', 'commonPasswords', 'ruleText'],
};

/** Each page's code. */
const CODE = {
  main: () => import('./components/PasswordsPage').then((m) => m.PasswordsPage),
  scoring: () => import('./components/ScoringPage').then((m) => m.ScoringPage),
  fun: () => import('./components/FunPage').then((m) => m.FunPage),
};

/** A page's component. */
export type PageCode<P extends Page> = Awaited<ReturnType<(typeof CODE)[P]>>;

const loading: Partial<Record<Page, Promise<void>>> = {};
const code: { [P in Page]?: PageCode<P> } = {};

function loadCode<P extends Page>(page: P): Promise<void> {
  return (loading[page] ??= (CODE[page]() as Promise<PageCode<P>>).then((component) => {
    code[page] = component as (typeof code)[P];
  }));
}

let installing: Promise<void> | undefined;
/** The web's catalogue, checked and installed, unless there is one already (a test's). */
const installCatalogue = () =>
  catalogInstalled() ? Promise.resolve() : (installing ??= import('./catalog/web').then(({ webCatalog }) => useCatalog(webCatalog())));

/**
 * Load a page: its code, the catalogue and the domains it needs, all asked
 * for at once. Rejects with the error of whichever fails first: code that
 * cannot be fetched, or the CatalogError of data that fails its check.
 */
export async function loadPage(page: Page): Promise<void> {
  const needs = PAGE_NEEDS[page];
  // Fetched while the catalogue that checks them is on its way; loadDomains then asks again, for the same modules.
  if (!catalogInstalled()) for (const name of needs) WEB_LOADERS[name]().catch(() => undefined);
  await Promise.all([loadCode(page), installCatalogue().then(() => loadDomains(needs))]);
}

/** A page's component once everything it needs is there, or undefined: what <Needs> draws, or waits for. */
export const loadedPage = <P extends Page>(page: P): PageCode<P> | undefined =>
  catalogInstalled() && domainsLoaded(PAGE_NEEDS[page]) ? (code[page] as PageCode<P> | undefined) : undefined;
