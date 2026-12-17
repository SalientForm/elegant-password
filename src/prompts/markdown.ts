// The Markdown both of the Fun page's prompts are written in. Their words are
// messages of the catalogue's prompts.json (prompts.*), read with say(); the
// shape (headings, lists, tables, code blocks) and every figure stay here.

import { plain, type MessageParams } from '../lib/messages';
import testTitles from '../lib/testTitles.json';

/** A message of the prompt documents, as plain Markdown: `spec.intro` is prompts.spec.intro. */
export const say = (id: string, params?: MessageParams) => plain(`prompts.${id}`, params);

export const code = (s: string) => `\`${s}\``;

/** A table: its headings, the rule under them, then a row of cells for each item. */
export const table = (head: readonly string[], rows: readonly (readonly (string | number)[])[]) =>
  [head, head.map(() => '---'), ...rows].map((cells) => `| ${cells.join(' | ')} |`).join('\n');

/** Every test title of the test files that pass, by file: a group as an item, its tests under it. */
export const testList = (wanted: (file: string) => boolean) =>
  testTitles
    .filter((f) => wanted(f.file))
    .map((f) => `**${f.file}**\n${f.titles.map((t) => (t.kind === 'group' ? `- ${t.title}` : `  - ${t.title}`)).join('\n')}`)
    .join('\n\n');
