// The bundled catalogue as tep and the package carry it: the base with the
// common passwords, the rules-text vocabulary, a configuration's messages and
// tep's, every one given as files, so it is whole and synchronous from the
// first call. It leaves out the web app's three message files (web.ts), so
// tep and the package do not carry the web's words.

import { BASE_PARTS } from './base';
import commonPasswords from './languages/en/common-passwords.json';
import cliMessages from './languages/en/messages/cli.json';
import configMessages from './languages/en/messages/config.json';
import ruleText from './languages/en/rule-text.json';
import { loadCatalog, type CatalogDomains } from './load';
import type { Catalog } from './schema';

export { BASE_PARTS } from './base';

/** The domains tep and the package carry, each as files. */
export const BUNDLED_DOMAINS = {
  commonPasswords,
  ruleText,
  'messages.config': configMessages,
  'messages.cli': cliMessages,
} as const satisfies CatalogDomains;

let built: Catalog | undefined;

/** The bundled catalogue (us-qwerty, English, without the web app's messages), loaded on first use and the same object after. */
export function bundled(): Catalog {
  built ??= loadCatalog(BASE_PARTS, BUNDLED_DOMAINS);
  return built;
}
