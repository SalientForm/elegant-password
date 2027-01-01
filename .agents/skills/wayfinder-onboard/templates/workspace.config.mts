/**
 * The Engineering Workspace of __PRODUCT__: the data half of its Workspace Wayfinder config. Plain values only: Vite, the
 * browser and plain node (the check scripts, through the root package.json `wayfinder.config`) all load it. Every
 * setting is documented in the kit's declarations, __WS__/node_modules/@salientform/workspace-wayfinder/dist/settings.d.ts.
 */
import type { WorkspaceSettings } from '@salientform/workspace-wayfinder';

export default {
  title: '__PRODUCT__ Workspace',
  product: '__PRODUCT__',
  repository: {
    url: '__REPO_URL__',
    branch: '__BRANCH__',
    // The workspace's own repository, a submodule of this one: a link to a file in the folder opens there.
    companion: { folder: '__WS__', url: '__COMPANION_URL__' },
  },
  // How `wayfinder sync` renders the app: with Tailwind v4 where the repository's apps build with it (the onboarding
  // skill, §1), else with the kit's compiled stylesheet.
  app: { tailwind: false },
  // The workspace's one port, its dev server's, assigned at setup from the repository's port rules (never a framework
  // default) and registered wherever the repository registers its ports. wayfinder() serves on it. It may be the name
  // of a variable in the files `env` lists, where the repository keeps its ports in its environment (the onboarding skill, §1).
  ports: { dev: __PORT__ },
  // Areas in header order. One the repository could fill and has not yet is a placeholder that says why and what would
  // fill it (see the onboarding skill, §2): make each reason true here, or replace the placeholder with the area's
  // settings. API, CLI, Platform Docs or Tools, where it does not apply, is not here but in `absentAreas`, a setting beside
  // this one, with the reason: absentAreas: { api: 'This is a library: it serves no API.' }.
  areas: {
    readme: {
      collection: 'readmes',
      sections: [],
      // One sentence on what the area holds here: name the package READMEs only where the repository has them.
      description: 'The repository README, rendered from source.',
    },
    audit: {
      // The folder of the review files and their index, in the workspace's own repository.
      reviews: '__WS__/reviews',
      // The roadmap, the TODO list and the architecture document, all required, in the kit's formats (the document-repo
      // skill writes them). The first two say in their headers which prefix, kinds, areas and sources they use.
      roadmap: 'docs/ROADMAP.md',
      todo: 'docs/TODO.md',
      architecture: 'docs/ARCHITECTURE.md',
    },
    features: {
      placeholder: {
        reason: 'No routed product UI with tests was found in this repository.',
        toFill: 'Add the product\'s routes and tests, then run assess-features, which writes the feature catalogue and its settings.',
      },
    },
    api: {
      placeholder: {
        reason: 'No OpenAPI 3 JSON document was found in this repository.',
        toFill: 'Emit one, then run assess-api, which sets areas.api.document and builds the consumer registry.',
      },
    },
    cli: {
      placeholder: {
        reason: 'The commands people type here have no pages yet.',
        toFill: 'Run assess-cli, which finds the commands, asks which are for people and writes a page for each; or leave the area out where there are none.',
      },
    },
    'platform-docs': {
      placeholder: {
        reason: 'No plain-language pages about the product were found in this repository.',
        toFill: 'Write the first page, or run assess-platform-docs to draft one per item of the product\'s navigation.',
      },
    },
    // Every agent skill a reader can meet, read from disk: nothing to set.
    'agent-skills': {},
    // Pages that do something for the reader, such as writing the prompt that starts an unattended run in T3 Code. They read
    // nothing of the repository, so there is nothing to set.
    tools: {},
    // The kit's advice for the repository, by topic. Style is a placeholder until assess-css runs; styling is optional,
    // so a repository that is not to be assessed keeps it (see the onboarding skill, §4).
    prescriptions: {
      style: {
        placeholder: {
          reason: 'The CSS and HTML user interface have not been assessed against the CSS standard.',
          toFill: 'Run assess-css, which writes the style register and sets areas.prescriptions.style; or leave this, since styling is optional.',
        },
      },
    },
    about: {
      manifest: '__WS__/src/about-manifest.ts',
      prose: '__WS__/prose',
      // The skills directory (skillsDir, default '.agents/skills') and the agent directories linking to each kit skill
      // (skillLinks, default ['.claude/skills']): set them here only where discovery differs from the defaults.
    },
  },
  content: {
    readmes: ['README.md'],
    // Every reviewed markdown file, so each has a document page and is found by search: the root's and docs/'s files,
    // the specs and plans, the About prose. Add a pattern for any other reviewed file (a package's own docs, say).
    markdown: ['*.md', 'docs/*.md', 'docs/specs/**/*.md', 'docs/plans/**/*.md', '__WS__/prose/*.md'],
    // The skills directory's real files: Vite's glob does not follow the agent directories' links. And the two
    // package.json files About reads: the workspace folder's has the check script.
    skills: [
      '.agents/skills/{assess-*,document-repo,roadmap,spec-and-plan,todo,wayfinder-*}/SKILL.md',
      '.agents/skills/{assess-*,document-repo,roadmap,spec-and-plan,todo,wayfinder-*}/scripts/*.mjs',
      '.agents/skills/{assess-*,document-repo,roadmap,spec-and-plan,todo,wayfinder-*}/REPOSITORY.md',
      'package.json',
      '__WS__/package.json',
    ],
    // The reviews folder: every markdown file, and each dot-directory it holds by a pattern naming it, since a glob
    // enters a dot-directory only where its pattern names one (the skills directory's review lands in
    // __WS__/reviews/.agents/skills/).
    reviews: ['__WS__/reviews/**/*.md', '__WS__/reviews/.agents/**/*.md'],
    sources: ['__WS__/src/about-manifest.ts'],
  },
} as const satisfies WorkspaceSettings;
