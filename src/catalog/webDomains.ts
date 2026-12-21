// The web app's domains that load when a page needs them (src/pages.ts,
// PAGE_NEEDS): each a dynamic import() that the bundler puts in a chunk of
// its own. Apart from web.ts, so a page can start fetching its domains while
// the base they are checked against is still on its way.

import type { DomainName } from './names';

export const WEB_LOADERS = {
  commonPasswords: () => import('./languages/en/common-passwords.json').then((m) => m.default),
  ruleText: () => import('./languages/en/rule-text.json').then((m) => m.default),
  'messages.config': () => import('./languages/en/messages/config.json').then((m) => m.default),
  'messages.cli': () => import('./languages/en/messages/cli.json').then((m) => m.default),
  'messages.scoringPage': () => import('./languages/en/messages/scoring-page.json').then((m) => m.default),
  'messages.prompts': () => import('./languages/en/messages/prompts.json').then((m) => m.default),
} as const satisfies Partial<Record<DomainName, () => Promise<unknown>>>;

/** A domain a page waits for. */
export type WebDomain = keyof typeof WEB_LOADERS;
