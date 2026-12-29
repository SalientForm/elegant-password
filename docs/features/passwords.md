---
title: Passwords
status: live
summary: The app's main page, in three columns (Options, Suggestions, Testing), where a draft of settings becomes a batch of suggested passwords.
routes: [/]
tests: [src/App.renders.test.tsx, src/App.domains.test.tsx]
sources: [index.html, src/App.tsx, src/main.tsx, src/pages.ts, src/frameGuard.ts, src/styles.css, 'src/assets/**', 'src/state/{PasswordsProvider,sessionStore,configStore,storage,keyValue,slow}.*', 'src/components/{ApplyBar,controls,hooks,icons,loader,columns,PasswordsPage,Message,Needs,SuggestionCard,SelectedList.SessionControls,columnScroll,scrollbars}.*', 'src/catalog/languages/*/messages/{shell,web}.json', 'src/catalog/{shell,web,webDomains}.ts', 'src/App.ErrorBoundary.*', 'src/lib/{pipeline,cache,sort}.*', src/lib/choices.ts, src/components/README.md, src/state/README.md]
readmes: [src/components/README.md, src/state/README.md]
platformDoc: docs/platform/20-passwords.md
---

The page a person lands on, and where the whole job is done: tell it about the site, pick a password, try it, keep it.

## Why it exists

Someone signing up for a site wants one good password now, not a lesson in password theory. They should be able to
arrive, see passwords already waiting, and leave with one they trust.

## What the user wants from it

- To see real suggestions straight away, before changing anything.
- To say what the site demands and how they type, without those changes throwing away a password they were looking at.
- To compare a handful of passwords side by side and understand why each scored as it did.
- To be sure nothing they see here goes anywhere else.

## What using it is like

The page's title and links appear first, with four pulsing dots under them if the rest takes a moment; a return visit
rarely shows them. Then three columns sit side by side: what you want on the left, the suggestions in the middle, and your testing and saved
passwords on the right. On a phone the same three are one tap apart. Changing an option does nothing until you say
so: your edits wait as a draft with "Discard" and "Submit changes", so you can adjust several things and then see one
new batch. Come back after a refresh and the same passwords are still there; close the tab and they are forgotten.
