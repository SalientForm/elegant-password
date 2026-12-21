// The words the web app shows before any page, or the catalogue, has loaded:
// the header, the navigation and the notice in another site's frame
// (shell.json). They come with the first file (src/main.tsx), which checks
// nothing; web.ts gives the same file to the catalogue, which does.

import shellMessages from './languages/en/messages/shell.json';

export const SHELL_MESSAGES: Readonly<Record<string, string>> = shellMessages;
