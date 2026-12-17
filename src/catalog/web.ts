// The web app's catalogue: the bundled one with the web app's own messages
// (web.json, scoring-page.json, prompts.json). They are in a module of their
// own so that tep and the package, which import load.ts and never this file,
// do not carry the web's words. The web app (src/main.tsx) and the tests
// (src/test.setup.ts) install it.

import { BUNDLED_PARTS, loadCatalog, type CatalogParts } from './load';
import promptsMessages from './languages/en/messages/prompts.json';
import scoringPageMessages from './languages/en/messages/scoring-page.json';
import webMessages from './languages/en/messages/web.json';
import type { Catalog } from './schema';

/** The bundled catalogue's files with the web app's messages added. */
export const WEB_PARTS: CatalogParts = {
  ...BUNDLED_PARTS,
  language: {
    ...BUNDLED_PARTS.language,
    files: { ...BUNDLED_PARTS.language.files, messages: { ...(BUNDLED_PARTS.language.files.messages as object), web: webMessages, scoringPage: scoringPageMessages, prompts: promptsMessages } },
  },
};

let built: Catalog | undefined;

/** The web app's catalogue (us-qwerty, English, every message), loaded on first use and the same object after. */
export function bundledWeb(): Catalog {
  built ??= loadCatalog(WEB_PARTS);
  return built;
}
