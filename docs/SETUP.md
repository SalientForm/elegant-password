# Setup

Reviewed: 2027-01-01

How to get Elegant Passwords running from a fresh clone, and how a version is released.

## Requirements

- **Node 24** or later (`engines` in `package.json`).
- **pnpm 11.5.0**, the version `packageManager` names; `corepack enable pnpm` provides it.
- **Linux, macOS or WSL** for `tep` (its clipboard tools and `~/.local/bin` link) and for `pnpm -C workspace sync`,
  which writes symlinks.
- **Chromium for Playwright**, once, for the browser smoke tests: `pnpm exec playwright install chromium-headless-shell`.
- No database, server or Docker: the app runs in the browser.

## Install

```bash
git clone https://github.com/SalientForm/elegant-password.git && cd elegant-password
pnpm install
```

For the command line alone, `pnpm link:cli` installs, builds and links it in one step ([`src/cli/`](../src/cli/README.md),
"Install").

The engineering workspace is a repository of its own, `SalientForm/elegant-password-ww`, checked out at `workspace/` as a
git submodule. It is private: without access to it the folder stays empty, and the app, `tep`, the library and every
check of theirs work all the same. With access, once after cloning:

```bash
git submodule update --init workspace
git -C workspace switch --no-overwrite-ignore main
pnpm -C workspace install
```

In a clone from before 2026-12-31, whose workspace was a plain folder, git leaves in `workspace/` what it ignored there and
then refuses the first command. Move that aside first: download the release's tarball to `/tmp`, then
`pnpm dlx --package=/tmp/salientform-workspace-wayfinder-<version>.tgz wayfinder remove`, which lists it and says how to go
on. It deletes nothing: the folder goes to `.git/wayfinder-removed/`.

Its Workspace Wayfinder tarball is committed under `workspace/vendor/`, so the install needs no registry token.

## Configure

- **Ports**: the project's block, 4270-4279 on `127.0.0.1`, holds the servers people use: the app's dev server in
  `vite.config.ts` (4270) and the workspace's in `workspace/src/workspace.config.mts` (4274). One-off servers take the
  block shifted by 10000 and are not in the hub's manifest: the smoke-test targets in `playwright.config.ts` (14272,
  14273). To try a branch, serve its worktree on the usual port ("Run").
- **`.env.development`**: `VITE_OWN_HOSTS`, the hosts besides `localhost` and `127.0.0.1` where the dev server is the
  app's own origin, so My list may be stored (`src/state/storage.ts`).
- **The deploy**: the repository variable `PAGES_DOMAIN` gives the app a domain of its own ("Deploy", below).
- **`.env`**: `WAYFINDER_GH_USER`, the GitHub account this checkout uses, which the workspace's skills read GitHub as. It is
  yours and git ignores it; nothing else needs the file.
- **`tep`**: `./tep.yml`, written by `tep config` ([`src/cli/`](../src/cli/README.md)).

## Run

```bash
pnpm dev                                    # http://127.0.0.1:4270
pnpm build:cli && pnpm tep g                # the command line
pnpm -C workspace dev                       # the engineering workspace: http://127.0.0.1:4274
```

To try a worktree's changes, serve that checkout on the same port through the workspace hub, then put `main` back:

```bash
pnpm -C ~/projects/salientform/zirlyn hub start elegant-passwords web --checkout "$PWD/.worktrees/<name>"
pnpm -C ~/projects/salientform/zirlyn hub start elegant-passwords web --checkout "$PWD"
```

## Test

```bash
pnpm typecheck          # tsc -b
pnpm test               # the unit tests (Vitest)
pnpm test:e2e           # the browser smoke tests, against the build on 14272 and the dev server on 14273
pnpm -C workspace check # the workspace's checks, its typecheck and its own tests; CI does not run them
pnpm measure:wizard     # times every tep config question against its 750 ms target
```

## Build

```bash
pnpm build              # the web app, into dist/
pnpm build:cli          # the command line, dist-cli/tep.mjs (one file, needs only Node 24)
pnpm build:package      # the library, into packages/core/dist/ (pnpm pack:package also packs its tarball)
pnpm -C workspace build # the workspace, into workspace/dist/
```

## Release

There are no versions or tags yet. Every push to `main`, merges included, deploys the web app to GitHub Pages after
the checks pass ("Deploy", below). `tep` is not published: a checkout installs it with `pnpm link:cli`. The library,
`@salientform/elegant-passwords` 0.1.0, is not on npm: `pnpm pack:package` makes its tarball in `packages/core/`
(publishing is `docs/TODO.md`, EP-4).

### Deploy

- **On every push to `main`**, merges included, `.github/workflows/pages.yml` runs:
  1. the checks in `check.yml` (types, unit tests, both builds and the browser smoke tests; the same workflow
     `ci.yml` runs on every branch push and pull request);
  2. a build under `/elegant-password/` (`BASE_PATH`), published to GitHub Pages at
     https://salientform.github.io/elegant-password/.
- **Framing.** GitHub Pages sends no headers the app can set, so its Content-Security-Policy is a meta tag, which
  cannot stop another site framing the page. Instead the built app, put in a frame, mounts nothing and shows a notice
  with a link that opens it in a tab of its own (`src/frameGuard.ts`). The dev server stays frameable, for preview
  panes.
- **Shared origin.** That address is an origin the organisation's other Pages sites share, so the app keeps My list
  and the current batch in memory there (see "What is kept, and where" in [`src/state/`](../src/state/README.md)).
- **A domain of its own:**
  1. add the DNS record GitHub Pages asks for (a `CNAME` to `salientform.github.io` for a subdomain);
  2. set the repository variable `PAGES_DOMAIN` to the host (Settings → Secrets and variables → Actions →
     Variables);
  3. push. The workflow then builds at `/`, writes `dist/CNAME`, and names the host in `VITE_OWN_HOSTS`, where the
     list is stored again.
- **Another dev host.** For a dev server reached through another host, name it in `.env.development`
  (`VITE_OWN_HOSTS`).

### The workspace's own commits

What is in `workspace/` is committed there, on its `main`, and not here; this repository holds only which commit of it goes
with its own. After a change in the folder:

1. commit and push this repository's own files first, on a branch;
2. run `pnpm -C workspace check`, which has every check, the typecheck and the workspace's own tests;
3. commit in the folder (`git -C workspace add <files>`, `git -C workspace commit`), then
   `pnpm --dir workspace exec wayfinder push --refreshed`, which looks at what changed by each area's own check, without the
   typecheck and the tests, and pushes it;
4. `pnpm --dir workspace exec wayfinder pointer`, which moves the pointer, and commit that here.

### Upgrading Workspace Wayfinder

`pnpm -C workspace exec wayfinder latest` says whether a newer release is out. To upgrade: download its tarball into
`workspace/vendor/`, `git -C workspace rm` the old one, then
`pnpm dlx --package="$PWD/workspace/vendor/salientform-workspace-wayfinder-<new>.tgz" wayfinder sync` (the folder's
install files, the workspace app and the kit's skills as the new version ships them), `pnpm -C workspace install`,
`node .agents/skills/assess-workspace/scripts/propose.mjs --write` (the list of what is installed, which names the release)
and `pnpm -C workspace check`. Review the diff and commit it as above: the skills here, the rest in the folder (the kit's README,
"Upgrading", which also says what each release needs beyond this). Do it in the main checkout, or in a worktree made with
`WAYFINDER_KEEP_WORKSPACE=1` and its submodule checked out as in "Install": other new worktrees leave the workspace out.
The workspace app's files are rendered by `pnpm -C workspace sync`: change the config, not them.
