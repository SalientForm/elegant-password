// The web app's catalogue: the base, with the web app's own messages
// (shell.json and web.json) as files and every other domain a loader
// (webDomains.ts). It is a chunk of its own: src/pages.ts loads and installs
// it beside the first page's code, behind the shell, which shows without it.

import { BASE_PARTS } from './base';
import webMessages from './languages/en/messages/web.json';
import { loadCatalog, type CatalogDomains } from './load';
import type { Catalog } from './schema';
import { SHELL_MESSAGES } from './shell';
import { WEB_LOADERS } from './webDomains';

/** The web app's domains: its own messages as files, the rest loaders. */
export const WEB_DOMAINS: CatalogDomains = { 'messages.shell': SHELL_MESSAGES, 'messages.web': webMessages, ...WEB_LOADERS };

let built: Catalog | undefined;

/** The web app's catalogue (us-qwerty, English), its base checked on first use and the same object after. */
export function webCatalog(): Catalog {
  built ??= loadCatalog(BASE_PARTS, WEB_DOMAINS);
  return built;
}
