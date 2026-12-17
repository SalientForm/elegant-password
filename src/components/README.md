# The web app's screens

`src/components/` is the React UI of the web app. It has three pages, which are hash links in `src/App.tsx`:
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
  - Each entry stores only the password and its hint, scored cold on display.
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
  - The section tabs on a phone and the Fun page's tabs are real tab lists (arrow keys, Home, End).
  - Each row of score badges is one tab stop the same keys move along.
  - Toggles report their pressed state, and status text is announced.

## When something fails

- **The clipboard failing** (insecure context, page not focused) selects the text instead of silently doing nothing.
- **A render error** shows a message and a button that forgets the session and reloads, never a blank page.
- **Work over 2 seconds** is reported as a failure, which `SlowNotice` shows until dismissed.
- **No network.** The built page carries a Content-Security-Policy that allows only the app itself and no network at
  all (`build/csp.ts`), plus `referrer: no-referrer`.
- **Framed by another page**, the built app mounts nothing and shows a notice with a link that opens it in a tab of
  its own (`src/frameGuard.ts`). The dev server stays frameable, for preview panes.

## Files

- `src/App.tsx`: the pages, the header navigation and the three columns
- `src/components/`: the React UI, one file per component with its test beside it
- `src/prompts/specPrompt.ts`, `cliPrompt.ts`: the Fun page's two prompts, the app's and then the command line's; `markdown.ts`: the Markdown both are written in
- `src/frameGuard.ts`: the built app, framed by another page, shows a notice and a link instead of itself
