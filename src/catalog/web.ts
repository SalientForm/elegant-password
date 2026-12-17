// The web app's catalogue: the base, and the web app's own messages
// (web.json) with it, as the shell shows them at first paint; every other
// domain is a loader, a dynamic import() that the bundler puts in a chunk of
// its own, loaded when a page that needs it is first shown (src/App.tsx,
// PAGE_NEEDS). Only the web app (src/main.tsx) installs it.

import { BASE_PARTS } from './base';
import webMessages from './languages/en/messages/web.json';
import { loadCatalog, type CatalogDomains } from './load';
import type { Catalog } from './schema';

/** The web app's domains: its own messages as files, the rest loaders. */
export const WEB_DOMAINS: CatalogDomains = {
  'messages.web': webMessages,
  commonPasswords: () => import('./languages/en/common-passwords.json').then((m) => m.default),
  ruleText: () => import('./languages/en/rule-text.json').then((m) => m.default),
  'messages.config': () => import('./languages/en/messages/config.json').then((m) => m.default),
  'messages.cli': () => import('./languages/en/messages/cli.json').then((m) => m.default),
  'messages.scoringPage': () => import('./languages/en/messages/scoring-page.json').then((m) => m.default),
  'messages.prompts': () => import('./languages/en/messages/prompts.json').then((m) => m.default),
};

let built: Catalog | undefined;

/** The web app's catalogue (us-qwerty, English), its base checked on first use and the same object after. */
export function webCatalog(): Catalog {
  built ??= loadCatalog(BASE_PARTS, WEB_DOMAINS);
  return built;
}
