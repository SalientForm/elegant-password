# Browser smoke tests

`pnpm test:e2e` drives a real Chromium through the app with Playwright. Run it after each iteration: it builds, starts
its own servers on ports above 11000 (the project's block shifted by 10000), and fails on any console error.

First time only: `pnpm exec playwright install chromium-headless-shell`.

## What runs

| Project | Specs | Target |
| --- | --- | --- |
| `built` | every browser spec but `mobile.spec.ts` | the built app, on 14272 |
| `dev` | the same specs | the dev server, on 14273 (React StrictMode, no Content-Security-Policy) |
| `phone` | `mobile.spec.ts` | the built app, at a phone's size |
| `cli` | `cli.spec.ts` | `tep` and the library as built, run as child processes; no browser |

- **`smoke.spec.ts`** covers loading, drafting and applying changes, the saved list and the user's own sentence, copy
  and the Fun page download, and the build refusing a frame.
- **`options.spec.ts`** covers the Options column: every typing mode, site preset and pasted wording, every field and
  contradiction, the fitting options, the swaps, the draft, and the settings as saved and as read back (earlier
  formats included).
- **`suggestions.spec.ts`** covers the sentence box, a card and its "Why?", the order, the bits panel, rules that leave
  nothing to make, the typing test, My list, the session, and storage that fails.
- **`pages.spec.ts`** covers the header and routing, the Scoring and Fun pages against the live app, accessibility,
  the error page and the slow notice, the Content-Security-Policy and what is stored, and the column layout.
- **`mobile.spec.ts`** fails on any element past the right edge, past its column or with its text cut off, and on any
  horizontal scroll, at 1000, 800, 412 and 360 px.
- **`cli.spec.ts`** builds `tep` and the library into a temporary folder and runs them as a user would: every command,
  flag, exit code and config file, the wizard through a pseudo-terminal, and the library's exports and README examples.
- **`support.ts`** holds what the browser specs share: the `test` that fails on a console error, and the page's
  landmarks.

`pnpm test:e2e:built` runs the `built` project alone. The ports are set in `playwright.config.ts`.
`E2E_REUSE=1 pnpm test:e2e` runs against servers already listening on the two ports, for quick repeat runs while
writing a test (`pnpm build` first, for the built one).

## Writing a test

- Tag every test with the feature it covers, `{ tag: '@feature:<id>' }`, where the id is a file name in
  [`docs/features/`](../docs/features/). The workspace's Features area maps tests to features by the tag, and
  `pnpm -C workspace check` fails on a test with none.
- A title is a present-tense sentence about behaviour, unique in its file.
