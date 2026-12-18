# The web app's screens

`src/components/` is the React UI of the web app. It has three pages, which are hash links in `src/pages.ts`:
**Passwords** (`#/`), **Scoring** (`#/scoring`) and **Fun** (`#/fun`). The components draw what the shared core
([`src/lib/`](../lib/README.md)) works out, and keep nothing themselves: state and storage are in
[`src/state/`](../state/README.md).

## Contents

- [The sentence box](#the-sentence-box)
- [Applying changes](#applying-changes)
- [Testing and My list](#testing-and-my-list)
- [Columns and narrow screens](#columns-and-narrow-screens)
- [The Scoring and Fun pages](#the-scoring-and-fun-pages)
- [Accessibility](#accessibility)
- [When something fails](#when-something-fails)
- [Words on screen](#words-on-screen)
- [Files](#files)

## The sentence box

- **One sentence box.** The die beside it generates a sentence, labelled *Generated*. Type your own, or edit the
  generated one, and it is labelled *Custom* ("Sally eats sweets" -> `Salli3@tswts!`).
  - Edited back to the generated words, the sentence is *Generated* again.
  - Submitted empty, the box generates a new one.
  - A sentence, like a hint, is at most 512 characters.
- **The sentence stays put.** A generated sentence is kept until you press the die beside it (which also replaces a
  custom one).
  - Refresh under Suggestions, the order and rule changes all rebuild the passwords from the same sentence.
  - A new typing mode generates a new one, unless the box holds a custom sentence.

## Applying changes

- **Submit, then it sticks.** Edits to the rules, swaps or sentence are a draft.
  - A snackbar at the foot of the page holds "Discard" and "Submit changes", and goes once there is nothing to submit.
  - Ctrl+Enter also submits; Escape discards, or in a text field first leaves the field.
  - Submitting saves the settings and regenerates; "Refresh" submits any draft too.

## Testing and My list

- **Test a password** (right column). Type any password and press Enter.
  - Every keystroke is timed as you type, so the first run is scored too and becomes the password under test.
  - Reported against the rubric's estimate: corrections (Backspace, Delete), time, words per minute and accuracy.
  - Shown with the Strength and Raw badges (from the password alone) and Difficulty, whose memory load without a hint
    is read off the password's own runs of letters and digits. Memorability needs a hint.
  - The password under test stays, through mistyped runs, until the Clear button, a paste or a new list entry replaces
    it. One that arrived without a hint can be given one.
  - Nothing is stored.
  - A pasted password is kept exactly, spaces at either end included, with one trailing line break dropped. More than
    one line, spaces alone or more than 128 characters are refused with the reason.
  - On a soft keyboard that names no keys (Android), the typing is read from how the text changes.
  - A keyboard button on every card and My list entry makes that password the one under test, with its hint, without
    saving or removing anything.
- **My list.** Add a suggestion one at a time; remove one, or clear the list.
  - Each entry stores the password and its hint, what zxcvbn said about it when it was added, and the configuration
    that made it. Everything else shown is scored cold on display, from the password and hint alone.
  - Each change is made to the list as stored, read again just before the write.
  - A change another tab makes shows at once, so two tabs never write over each other.
- **Showing and copying a password.**
  - A password cut short by its column ends in an ellipsis; a click or tap shows the whole of it, wrapped, and the
    next folds it back.
  - On a desktop, a password is copied like any text, by selecting it.
  - A touch screen gets a Copy button on each card and list entry.

## Columns and narrow screens

- **Three columns.**
  - Left: the rules and swaps.
  - Middle: suggestions, ordered by Difficulty (easiest to type first) by default, or by Memorability or Strength with
    the toggle above them; the choice is remembered.
  - Right: the password tester above your list.
  - The outer columns are fixed and the middle one takes the rest. The page scrolls until the title row and tabs are
    gone; then each column sticks and scrolls on its own.
- **Narrow screens.**
  - 1100 px and below: no room for three columns.
  - 801-1100 px: two stay open, Suggestions and one outer column (Options at first, whenever the page loads or the
    width enters the range); the third shrinks to a button.
  - 800 px and below: one column stays open and the other two shrink.
  - A shrunken column is a button, "Options", "Suggestions" or "Testing", centred in a thin sticky strip that keeps
    the column's place; it opens its column and shrinks another.
  - Phone (600 px and below): the open column takes the whole width, under a bar stuck to the top. The page links fold
    into a menu behind a hamburger at its left, and the three column tabs sit centred.
  - Down to a flagship phone's width nothing is clipped or scrolls sideways: tables stack, the keyboard map scales,
    rows wrap.
  - A phone-sized Playwright project (`pnpm test:e2e`, project `phone`) fails on any element past the right edge, past
    its column or with its text cut off, and on any horizontal scroll, at 1000, 800, 412 and 360 px.
- **Scroll bars** where the browser's take up room (Windows): no arrows and no track, a thin rounded handle shown only
  while the pointer is over the area or it scrolls, like macOS with scroll bars shown automatically.

## The Scoring and Fun pages

- **Scoring page** (`#/scoring`): how Raw, Strength and the bits, the difficulty score and memorability are worked
  out, with the full rubric, the options each typing mode fills in and what they measure, and time-to-guess tables.
- **Fun page** (`#/fun`): a full rebuild-the-app spec prompt, generated from the live constants and rendered as
  formatted text, with Copy and Download of the markdown. It embeds the algorithm flow document verbatim as a
  validation section.

## Accessibility

- **Accessible.**
  - Each page is a `main` landmark under one level-1 heading, the app's title in the header. The Passwords page stays
    mounted behind the other two, its `main` hidden.
  - The Fun page draws a prompt one heading level down, its `#` title as a level-2 heading with its sections beneath
    it. The markdown that Copy and Download give keeps its own levels.
  - The section tabs on a phone and the Fun page's tabs are real tab lists (arrow keys, Home, End).
  - Each row of score badges is one tab stop the same keys move along.
  - Toggles report their pressed state, and status text is announced.

## When something fails

- **The clipboard failing** (insecure context, page not focused) selects the text instead of silently doing nothing.
- **A render error** shows a message and a button that forgets the session and reloads, never a blank page.
- **Passwords the tab stopped in the middle of making** (a crash, or the tab closed) are not made again on the next
  load: the Suggestions column says so, with the sentence still in the box, until Refresh or a change asks again
  ([`src/state/`](../state/README.md)).
- **Work over 2 seconds** is reported as a failure, which `SlowNotice` shows until dismissed.
- **No network.** The built page carries a Content-Security-Policy that allows only the app itself and no network at
  all (`build/csp.ts`), plus `referrer: no-referrer`.
- **Framed by another page**, the built app mounts nothing and shows a notice with a link that opens it in a tab of
  its own (`src/frameGuard.ts`). The dev server stays frameable, for preview panes.

## Words on screen

- **Every word is a message.** What the web app says, from the title to a tooltip, is a message of the catalogue
  ([`src/catalog/`](../catalog/README.md#messages)): `shell.json` (`shell.*`) for the header,
  the navigation and the frame's notice, `web.json` (`web.*`) for the rest of the app, `scoring-page.json`
  (`scoringPage.*`) for the Scoring page's prose, `prompts.json` (`prompts.*`) for the Fun page's prompts. These four
  are the web app's own: `src/pages.ts` installs `webCatalog()` (`src/catalog/web.ts`), whose source offers them as
  domains, so tep and the package do not carry them. `shell.json` comes with the first file, `web.json` with
  the catalogue, and the others when a page that reads them is first shown ("Loading", below). A component names its messages by id; the shape of what it draws
  (paragraphs, lists, tables, which element holds what) stays in the component, and a figure it quotes is a parameter.
- **Plain text** (a text node, a `title`, an `aria-label`, a `placeholder`) is `plain(id, params)` from
  `src/lib/messages.ts`.
- **Text with tags** (`<code>`, `<strong>`, `<em>`, `<a href>`) is `<Message id params />` (`Message.tsx`), which draws
  each tag as its element from the message's parts (`msgNodes`), never from `msg()`'s string: a value, a password or a
  pasted rule is always text. A link in a message goes to another site, so it opens in a new tab with no referrer.
  `Message` draws the same markup the JSX it replaced did, text node for text node as `innerHTML` reads it.
- **What stays in the code.** The error page's words (it is also the page for a catalogue that failed its check, when
  there is no message to read), notation (a range's `–`, the rubric's `<` and `≥`, a swap's `→`, a footnote's number),
  class names, ids, storage keys and developer errors (`usePasswords` outside its provider). The prose scan
  (`src/catalog/coverage.test.ts`) fails on any other sentence left in the code.

## Loading

The app shows something as soon as it can, in three steps:

1. **The animation.** `index.html` holds it (`#loader`, four dots) and links the stylesheet itself, so it shows before
   any script has run. It is outside React's root and nothing redraws it: `loader.ts` only hides it and shows it
   again, so it goes on unbroken, in the same place, through the next step. It appears after 200 ms (`styles.css`), so
   a load from the cache shows none of it, and keeps still under `prefers-reduced-motion`.
2. **The layout.** The first file is the shell: the header, the navigation and the error page, with `shell.json` for
   words. `src/boundaries.test.ts` pins every file in it; nothing there may import a page, the engine or the
   catalogue.
3. **The page.** `src/pages.ts` lists each page's code and the data it reads (`PAGE_NEEDS`), and `loadPage` asks for
   the code, the catalogue and the data at once, beginning before the first render. `Needs.tsx` waits for them, the
   animation still showing and "Loading…" there for a screen reader, then draws the page. A failure reaches the error
   page. A page loaded before is drawn at once.

## Files

- `src/main.tsx` (startup), `src/App.tsx` (the shell: the header, the navigation, the phone bar and the error page),
  `src/pages.ts` (the pages and what each loads)
- `src/components/`: the React UI, a module for each part of the page; a test is named `<module>.<component>.test.tsx`
  where the component it covers shares a module
  - `PasswordsPage.tsx`: the Passwords page, its three columns and the state it owns; `columns.ts`: the columns' names
  - `controls.tsx`: what every card is built from: icon buttons, the number field, rows of toggle buttons, tick boxes,
    tables that stack, tabs, the Copy button and the instant tip
  - `icons.tsx` (the inline SVG icons), `hooks.ts` (listening for events, Enter in a field, the media queries, the
    shared ResizeObserver, the press-twice confirm)
  - `SiteRules.tsx` (the Presets card: typing mode and site rules), `RequirementsForm.tsx` (with the line beside an
    option changed from its mode's, and the problems to show), `Sentence.tsx` (the fitting options and the sentence
    box), `TwistsPanel.tsx`: the Options column
  - `SuggestionCard.tsx` (a card, with its badges, password text, keyboard map and difficulty table, and a My list
    entry), `StrengthPanel.tsx` (the two bits cards): the Suggestions column
  - `TypingTest.tsx`, `SelectedList.tsx` (My list and the session card): the Testing column
  - `ApplyBar.tsx`: the two snackbars, unapplied changes and slow work
  - `Message.tsx`: a message of the catalogue with its tags drawn as elements
  - `Needs.tsx`: a page once its code and data are loaded, its fallback until then; `loader.ts`: the loading animation
  - `ScoringPage.tsx` (with its rubric and mode tables), `FunPage.tsx`: the other two pages
  - `scrollbars.ts`, `columnScroll.ts`: scroll bars shown while in use, and the page scrolling before its columns
- `src/prompts/specPrompt.ts`, `cliPrompt.ts`: the Fun page's two prompts, the app's and then the command line's; `markdown.ts`: the Markdown both are written in
- `src/frameGuard.ts`: the built app, framed by another page, shows a notice and a link instead of itself
