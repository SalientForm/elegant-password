// The whole bundled catalogue, every domain given as files: what the tests
// install (src/test.setup.ts), so the core and the web app's components read
// the same data as the web app does once its pages' domains are loaded,
// without waiting for any.

import { BUNDLED_DOMAINS } from './bundled';
import { BASE_PARTS } from './base';
import promptsMessages from './languages/en/messages/prompts.json';
import scoringPageMessages from './languages/en/messages/scoring-page.json';
import webMessages from './languages/en/messages/web.json';
import { loadCatalog, type CatalogDomains } from './load';
import type { Catalog } from './schema';
import { SHELL_MESSAGES } from './shell';

/** Every domain, as files. */
export const COMPLETE_DOMAINS = {
  ...BUNDLED_DOMAINS,
  'messages.shell': SHELL_MESSAGES,
  'messages.web': webMessages,
  'messages.scoringPage': scoringPageMessages,
  'messages.prompts': promptsMessages,
} as const satisfies CatalogDomains;

let built: Catalog | undefined;

/** The bundled catalogue with every domain installed, loaded on first use and the same object after. */
export function complete(): Catalog {
  built ??= loadCatalog(BASE_PARTS, COMPLETE_DOMAINS);
  return built;
}
