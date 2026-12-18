// The names of a catalogue's message files and domains, apart from their
// schemas (schema.ts), so that code which only asks for one by name does
// not load zod: the web app's shell reads its messages before the catalogue
// is there (src/lib/messages.ts).

/**
 * The message files of a language: core.json, the core's (src/lib);
 * config.json, a configuration's (src/lib/config); cli.json, tep's
 * (src/cli); shell.json, what the web app shows before a page has loaded
 * (src/App.tsx, src/frameGuard.ts); web.json, the web app's other words
 * (src/components, src/state); scoring-page.json, the Scoring page's
 * prose; prompts.json, the Fun page's two prompt documents (src/prompts). A
 * file's name in camelCase is its messages' first word:
 * scoring-page.json's are scoringPage.*.
 */
export const MESSAGE_FILES = ['core', 'config', 'cli', 'shell', 'web', 'scoringPage', 'prompts'] as const;

/** Every domain's name: a file of the language beyond the base (schema.ts, DOMAIN_SCHEMAS). */
export const DOMAIN_NAMES = ['commonPasswords', 'ruleText', 'messages.config', 'messages.cli', 'messages.shell', 'messages.web', 'messages.scoringPage', 'messages.prompts'] as const;

/** A domain's name: `commonPasswords`, `messages.web`. */
export type DomainName = (typeof DOMAIN_NAMES)[number];
