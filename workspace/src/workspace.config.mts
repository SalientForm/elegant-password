/**
 * The Engineering Workspace of Elegant Passwords: the data half of its Workspace Wayfinder config. Plain values only: Vite, the
 * browser and plain node (the check scripts, through the root package.json `wayfinder.config`) all load it. Every
 * setting is documented in the kit's declarations, node_modules/@salientform/workspace-wayfinder/dist/settings.d.ts.
 */
import type { WorkspaceSettings } from '@salientform/workspace-wayfinder';

export default {
  title: 'Elegant Passwords Workspace',
  product: 'Elegant Passwords',
  repository: { url: 'https://github.com/SalientForm/elegant-password', branch: 'main' },
  // The workspace's own dev and preview ports, inside the repository's block 4270-4279 (never a framework default).
  // wayfinder() serves on them.
  ports: { dev: 4274, preview: 4275 },
  // Areas in header order: all six, always. An area the repository cannot support yet is a placeholder that says why
  // and what would fill it (see the onboarding skill, §2).
  areas: {
    readme: {
      collection: 'readmes',
      sections: [],
      description: 'The repository README, rendered from source.',
    },
    audit: {
      // The folder of the review files and their index.
      reviews: 'docs/reviews',
      // The roadmap, the TODO list and the architecture document, in the kit's formats, with the values a phase's Kind
      // and a TODO entry's Area take and the TODO Source values that are not paths. Every roadmap and TODO id carries
      // the prefix: EP-M1.1, EP-X1, EP-4.
      idPrefix: 'EP',
      roadmap: 'docs/ROADMAP.md',
      phaseKinds: ['feature', 'infrastructure', 'migration'],
      todo: 'docs/TODO.md',
      todoAreas: ['app', 'core', 'cli', 'docs', 'repo'],
      todoSources: ['idea', 'user', 'dossier', 'audit'],
      architecture: 'docs/ARCHITECTURE.md',
    },
    features: {
      placeholder: {
        reason:
          'Left out by the user\'s decision of 2026-11-10: the app\'s three pages (Passwords, Scoring, Fun) are hash links in src/App.tsx, not a router the kit reads, and its features are described in the README and docs/FEATURES.md.',
        toFill: 'Decide to generate the feature catalogue, then run assess-features, which writes it and its settings.',
      },
    },
    api: {
      placeholder: {
        reason:
          'Elegant Passwords has no HTTP API: it runs in the browser and the tep CLI, and its package is a library, so there is no OpenAPI document.',
        toFill: 'Add an HTTP API with an OpenAPI 3 JSON document, then run assess-api.',
      },
    },
    'platform-docs': {
      placeholder: {
        reason:
          'Left out by the user\'s decision of 2026-11-10: the product is explained to its users by the README and the app\'s own Scoring page, and no plain-language pages are kept in docs/.',
        toFill: 'Decide to keep plain-language pages, then run assess-platform-docs to draft one per page of the app.',
      },
    },
    about: {
      manifest: 'workspace/src/about-manifest.ts',
      prose: 'docs/workspace',
    },
  },
  content: {
    readmes: ['README.md'],
    // Every reviewed markdown file, so each has a document page and is found by search: the root's and docs/'s files,
    // the specs and plans, the About prose.
    markdown: ['*.md', 'docs/*.md', 'docs/specs/**/*.md', 'docs/plans/**/*.md', 'docs/workspace/*.md'],
    // The skills directory's real files: Vite's glob does not follow the agent directories' links.
    skills: [
      '.agents/skills/{assess-*,document-repo,todo,wayfinder-onboard}/SKILL.md',
      '.agents/skills/{assess-*,document-repo,todo,wayfinder-onboard}/scripts/*.mjs',
      '.agents/skills/{assess-*,document-repo,todo,wayfinder-onboard}/REPOSITORY.md',
      'package.json',
    ],
    // The reviews folder: every markdown file, and each dot-directory it holds by a pattern naming it, since a glob
    // enters a dot-directory only where its pattern names one (the skills directory's review lands in
    // docs/reviews/.agents/skills/).
    reviews: ['docs/reviews/**/*.md', 'docs/reviews/.agents/**/*.md'],
    sources: ['workspace/src/about-manifest.ts'],
  },
} as const satisfies WorkspaceSettings;
