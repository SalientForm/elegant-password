# Elegant Passwords

Elegant Passwords makes passwords that are hard to guess, easy to remember and fast to type. Give it a site's rules and
it suggests passwords that read as a sentence, each with its scores and an explanation:

```text
13 worthy storks openly pet twisty toys
```

It runs in three places, all on one shared engine, so a password is made and scored the same way in each:

- **In the browser**, at https://salientform.github.io/elegant-password/. Nothing leaves the page: there is no server
  and no network.
- **In a terminal**, as the `tep` command.
- **In your own project**, as the TypeScript library `@salientform/elegant-passwords`.

## Features

A password starts as a sentence, drawn at random or your own, and is fitted to the site's rules. The sentence is kept
as the hint.

- **Sentence engine.** Draws a sentence from a grammar over word pools with `crypto.getRandomValues`, or takes yours,
  then fits it: words shrink, capitals and swaps meet the required characters, padding meets a minimum length.
- **Typing model.** A QWERTY cost model ranks words and scores difficulty under four rubrics: ten-finger, two-finger,
  one-handed and minimal-quick.
- **Site rules.** Six presets, or the sign-up form's wording read by a pattern parser. One validator finds every
  contradiction, and nothing is generated while one stands.
- **Scoring.** Raw, Strength and bits (by what an attacker knows), the zxcvbn library's reading, and difficulty and
  memorability out of 100. Raw and Strength are functions of the password alone.
- **Client-side only.** No server, and a Content-Security-Policy that allows no network. Settings (one configuration,
  in `tep`'s format) and My list are in localStorage; the current passwords and sentence in sessionStorage.

Why each feature exists, from the user's side, is in the [feature catalogue](docs/features/). The technical detail
lives beside the code it describes:

| To read about | See |
| --- | --- |
| Sentences, site rules, typing comfort and modes, scoring | [`src/lib/`](src/lib/README.md) |
| The pages, the typing test, My list, narrow screens | [`src/components/`](src/components/README.md) |
| What is stored, where, and the session | [`src/state/`](src/state/README.md) |
| The word lists, swaps, presets and messages, and adding a language | [`src/catalog/`](src/catalog/README.md) |
| How to use each page and command | [`docs/platform/`](docs/platform/), [`docs/cli/`](docs/cli/) |

## Command line

`tep` makes the same passwords in a terminal (Linux and macOS). It needs Node 24 and pnpm:

```sh
git clone https://github.com/SalientForm/elegant-password.git && cd elegant-password && pnpm link:cli
```

```sh
tep g                                    # ./tep.yml if there is one, else the defaults
tep g --site short-max-16 -n 3           # a site preset, three passwords
tep g --rules "8-20 characters, at least one number" --format json
tep config bank.yml                      # a few questions, then: tep g -c bank.yml
```

`tep.yml` is config version 2, which names the `typing-mode` (`--typing-mode` on the command line) and the
`app-mode`; version 1 files, with `mode`, still read.

Install options, behaviour and exit codes are in [`src/cli/`](src/cli/README.md); every flag is in
[`docs/cli/`](docs/cli/20-generate.md), and `tep help g` lists them too.

## Library

`@salientform/elegant-passwords` is the core for other projects, configured in the same format as `tep.yml`. It is
not on npm yet: pack it in a checkout and install the tarball, or depend on the folder.

```sh
pnpm pack:package    # packages/core/salientform-elegant-passwords-0.1.0.tgz
```

```ts
import { resolveConfig, generate, scorePassword } from '@salientform/elegant-passwords';

const resolved = resolveConfig({ version: 2, 'typing-mode': 'one-handed', site: 'short-max-16' });
if (resolved.ok) console.log(generate(resolved.settings, { count: 3 }));
```

The API, the configuration and installing are in [`packages/core/`](packages/core/README.md).

## How it works

Both front ends call one engine, [`src/lib/`](src/lib/README.md): it draws a sentence, fits it to the rules and scores
the result. Its data (words, swaps, keyboard, presets and every sentence it says) is a catalogue of JSON files,
[`src/catalog/`](src/catalog/README.md), that each front end loads at startup. [The algorithm flow](docs/algorithm-flow.md) maps every rule to the step that enforces it, with
flowcharts, and [the design decisions](docs/decisions.md) say why each choice was made.

## Use

Needs Node 24 and pnpm (`corepack enable pnpm`). Then `pnpm install`, and:

| Command | What it does |
| --- | --- |
| `pnpm dev` | the app's dev server: http://127.0.0.1:4270 |
| `pnpm test` | unit tests (Vitest) |
| `pnpm test:e2e` | browser smoke tests (Playwright); see [`e2e/`](e2e/README.md) |
| `pnpm build:cli` | the command line, `dist-cli/tep.mjs`; `pnpm tep g` runs it |
| `pnpm build:package`, `pnpm pack:package` | the library, into `packages/core/dist/`, and its tarball |
| `pnpm -C workspace dev` | the engineering workspace (Workspace Wayfinder), where you have it: http://127.0.0.1:4274 |
| `pnpm -C workspace check` | the workspace's checks: reviews, the document set, features, the CLI pages, skills |

[`docs/SETUP.md`](docs/SETUP.md) has the full setup, every command and the ports.

## Deploy

Every push to `main` runs the checks, then publishes the build to GitHub Pages. The app can also take a domain of its
own. Both are in [`docs/SETUP.md`](docs/SETUP.md#deploy).

## Layout

| Path | What it holds |
| --- | --- |
| [`src/lib/`](src/lib/README.md) | the shared core: every algorithm, with no browser, Node or React |
| [`src/catalog/`](src/catalog/README.md) | the data the core reads: word lists, swaps, the keyboard layout, presets, scoring tables, limits and every message, as JSON |
| [`src/components/`](src/components/README.md), `src/App.tsx` | the web app's React UI |
| [`src/state/`](src/state/README.md) | the web app's state, storage and generation |
| [`src/cli/`](src/cli/README.md) | the `tep` command line |
| [`packages/core/`](packages/core/README.md) | what the library needs to be built and packed from `src/lib` |
| [`e2e/`](e2e/README.md) | the browser smoke tests |
| `build/`, `scripts/` | the Content-Security-Policy added at build time; `pnpm link:cli` and the measurement scripts |
| `.github/workflows/` | `check.yml`, the checks, called by `ci.yml` (branches and pull requests) and `pages.yml` (the deploy) |
| `docs/` | the algorithm flow, the design decisions, the roadmap and TODO list (`EP-` ids), and the document set |
| `docs/features/`, `docs/cli/`, `docs/platform/` | the feature catalogue, the CLI pages and the plain-language guide the workspace renders |
| `workspace/` | the engineering workspace (Workspace Wayfinder), a git submodule: a private repository of SalientForm's. The folder is empty in a clone without it, and nothing else here needs it |
| `.agents/skills/` | the workspace's skills |

## License

[MIT](LICENSE), copyright SalientForm.
