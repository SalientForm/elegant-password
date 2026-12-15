# Browser smoke tests

`pnpm test:e2e` drives a real Chromium through the app with Playwright. Run it after each iteration: it builds, starts
its own servers on ports above 11000 (the project's block shifted by 10000), and fails on any console error.

First time only: `pnpm exec playwright install chromium-headless-shell`.

## What runs

| Project | Spec | Target |
| --- | --- | --- |
| `built` | `smoke.spec.ts` | the built app, on 14272 |
| `dev` | `smoke.spec.ts` | the dev server, on 14273 |
| `phone` | `mobile.spec.ts` | the built app, at a phone's size |

- **`smoke.spec.ts`** covers loading, drafting and applying changes, the saved list and the user's own sentence, copy
  and the Fun page download, and the build refusing a frame.
- **`mobile.spec.ts`** fails on any element past the right edge, past its column or with its text cut off, and on any
  horizontal scroll, at 1000, 800, 412 and 360 px.

`pnpm test:e2e:built` runs the `built` project alone. The ports are set in `playwright.config.ts`.

## Writing a test

- Tag every test with the feature it covers, `{ tag: '@feature:<id>' }`, where the id is a file name in
  [`docs/features/`](../docs/features/). The workspace's Features area maps tests to features by the tag, and
  `pnpm workspace:check` fails on a test with none.
- A title is a present-tense sentence about behaviour, unique in its file.
