# Wayfinder Onboard: Elegant Passwords

## Rules

### Shape

- A single-package pnpm repository (no workspaces, no monorepo tool). The workspace is `workspace/`, a git submodule
  since 2026-12-31: the private repository `SalientForm/elegant-password-ww`, its companion, with its own install, lockfile,
  `vendor/` tarball and reviews. The root keeps the `wayfinder` pointer in `package.json`, `.gitmodules` and no script.
  Vitest's root config excludes `workspace/**`.
- This repository is public and the companion is private (the user's yes of 2026-12-31): anyone can see that it exists, and the
  README and `docs/SETUP.md` say that nothing else needs it.
- The workspace is a development tool: the product's production dependencies, its root `tsconfig.json` (which does
  not include `workspace/`) and its GitHub Pages build (`pnpm build`, the root `vite.config.ts`) do not change.
- No Tailwind: `workspace/src/styles.css` imports the kit's compiled `styles.css`.
- Repository: `https://github.com/SalientForm/elegant-password` (the remote's SSH alias `salientform-github` is
  `github.com`), branch `main`. GitHub is read as the account `.env` names (`WAYFINDER_GH_USER`); git ignores `.env`.

### Ports

4274 (dev), inside the repository's block 4270-4279 (the machine-wide port table, outside the repository). It is the
workspace's one port, registered in the block and the hub's manifest, Tailscale Serve `:4274`. The user's rules of
2026-12-15: a branch is tried by serving its worktree on the usual port (`hub start --checkout`), and one-off servers (test
targets, a build being verified) take ports above 11000, the block shifted by 10000, recorded in no config, env file or
manifest. The ports are told in `docs/SETUP.md` ("Configure" and "Run") and the README's "Use" commands. 4270 is the
product's dev server; 14272 and 14273 its Playwright targets.

### Areas

- **API is left out** (`absentAreas`): there is no HTTP API or OpenAPI document. The user's rule of 2026-12-06 is that its
  screen is left out when there is no API.
- **CLI** is generated since 2026-12-31, from `docs/cli/`: the overview, and a page for each of `tep g`, `tep config` and
  `tep uninstall`. The user's rule of 2026-12-06 is that a repository with a CLI documents it in its workspace; the kit has the
  area since 0.9.0. Commit 5cd7ecf holds the one built by hand before (`areas.cli`, a second `createPlatformDocsArea` with slug
  `cli`, About prose `docs/workspace/cli.md`), which is no longer needed. The pages were written from `tep help`. Build nothing by
  hand in `workspace.tsx`: `pnpm -C workspace sync` renders that file.
- **Tools** is generated: the user runs agents in T3 Code.
- **Features and Platform Docs** are generated since 2026-12-06 (the user's decision of 2026-11-10 to leave them out was
  reversed). The library (`@salientform/elegant-passwords`) and the tep CLI are features without a route.
- **Hooks file:** `workspace/src/workspace.hooks.mjs` reads `PAGES` (`src/pages.ts`), `COLUMNS` (`src/components/columns.ts`)
  and their labels in the catalogue for `productRoutes` (hash links as paths: `#/scoring` is `/scoring`) and `navLabels`; and
  `cliHelp` runs `tep` from its source for the help of each command.
- **Header links:** none. **Theme:** the kit's. The product's own dark mode (the `dark` class set from the OS) is apart.

### Skills

Installed in `.agents/skills` (the default), with a relative symlink per skill in `.claude/skills` (the default
`skillLinks`), both committed; `.gitignore` ignores only `.claude/settings.local.json`.

### The kit

The kit is `@salientform/workspace-wayfinder` (SalientForm's own repository, `workspace-wayfinder`; proprietary), installed
from the release tarball in `workspace/vendor/`, committed, as the workspace folder's dependency (rendered by `wayfinder
sync`); there is no registry. Since 0.9.0 the folder and its tarball are in the companion, not here. Since 0.6.0 nothing of it is
in the root's dependencies: the kit, `@tanstack/react-router` and the root `pnpm-workspace.yaml`, which
only left the kit out of pnpm's release-age check, went from the root then. To upgrade: the kit README's "Upgrading" and its
notes for the versions between, as `docs/SETUP.md` says.

### CI

The workspace's check is not in CI: the companion is private, and `check.yml` would need a token that can read it. From
2026-11-11 to 2026-12-31 it was, by the user's decision of then; the list of the removal that they agreed to on 2026-12-31 takes
its two steps out. Run `pnpm -C workspace check` where the folder is.

## Last run

2026-12-31: the candidate 0.9.0-rc.1 installed afresh, at the user's word, in place of 0.8.0. `wayfinder remove` moved the older
folder aside (`.git/wayfinder-removed/`), and `wayfinder init` made the companion. The older answers were read from commit
b0efe43. (0.1.0 was installed on 2026-11-11, then upgraded to 0.3.0 on 2026-12-06, 0.4.0, 0.6.0 on 2026-12-15 and 0.7.0 on
2026-12-21, and 0.8.0 installed afresh on 2026-12-29, at the user's word: the 0.7.0 workspace folder, the kit's skills and
their links were removed then, `wayfinder init` ran from the release tarball, and the rules above were carried over and
corrected where the release or the repository had changed.)

- **Kept and brought to this release's format:** the document set, the reviews (now in `workspace/reviews/`), the ten features, the
  four Platform Docs pages, the four CLI pages, and the hooks file, with `cliHelp` added. Every older setting still has a field.
- **Built again:** the config, the route mirror, the feature audit, the About manifest.
- **New:** the CLI, Skills and Tools areas; the exported pages in `workspace/generated/`.
- **Of the install of 2026-12-29, and still so:** the first feature audit, `docs/COMPLETED.md`, `origins.product` (4270), so
  Features' routes link into the app, and `packages/core`'s README on the Readme Index. That install kept the document set, the
  reviews, the ten features, the four Platform Docs pages and the hooks file (unchanged) too, and built the config, the route
  mirror and the About manifest again.
- **Placeholders:** Prescriptions' Style, since the CSS is not assessed until the user asks for it (`assess-css`); Audit's UI gaps,
  likewise (`assess-ui-gaps`); the Features area's coverage, since no test config writes a `json-summary` report; its test
  results, since none are recorded from CI; and the four Platform Docs pages, until a person has read them.
- **Exclusions:** nothing to add. Vitest already leaves `workspace/**` out, there is no root linter or formatter, and no
  image is built.
- **Git hooks:** the worktree hook updated in place; the document check installed in four hooks.

2027-01-01: upgraded in place to 0.9.0-rc.2, by the README's "Upgrading". What changed in the documents: the sweep's exception for
`src/lib/config/resolve.ts` is gone with the fault it was for (`assess-feature-audit`'s record), and
`docs/SETUP.md` names one more command of an upgrade and what an older clone does first.

2027-01-01: moved from that candidate to the release, 0.9.0, by the same commands. Nothing differs between the two but the version, so no
skill, setting or other document changed.
