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
  // The workspace's own dev and preview ports, assigned at setup from the repository's port rules (never a framework
  // default) and registered wherever the repository registers its ports. wayfinder() serves on them.
  ports: { dev: 4274, preview: 4275 },
  // The product's own dev server (pnpm dev, vite.config.ts). It is deployed on GitHub Pages, another origin, so a build
  // of the workspace never links to it (no path).
  links: [{ label: 'Elegant Passwords', port: 4270 }],
  // The product's route mirror: its three hash pages, built by assess-features from the hooks file's productRoutes.
  productRoutes: 'wayfinder/src/product-routes.json',
  // Areas in header order: all seven, always. An area the repository cannot support yet is a placeholder that says why
  // and what would fill it (see the onboarding skill, §2): make each reason true here, or replace the placeholder with
  // the area's settings.
  areas: {
    readme: {
      collection: 'readmes',
      sections: [],
      // One sentence on what the area holds here: name the package READMEs only where the repository has them.
      description: 'The repository README, rendered from source.',
    },
    audit: {
      // The folder of the review files and their index.
      reviews: 'docs/reviews',
      // The roadmap, the TODO list and the architecture document, all required, in the kit's formats (the document-repo
      // skill writes them), with the values a phase's Kind and a TODO entry's Area take and the TODO Source values that
      // are not paths. Every roadmap and TODO id carries the prefix: EP-M1.2, EP-X3, EP-4.
      idPrefix: 'EP',
      roadmap: 'docs/ROADMAP.md',
      phaseKinds: ['feature', 'infrastructure', 'migration'],
      todo: 'docs/TODO.md',
      todoAreas: ['core', 'repo', 'cli', 'app'],
      todoSources: ['idea', 'dossier', 'user', 'audit', 'feature-audit:'],
      architecture: 'docs/ARCHITECTURE.md',
      specDirs: ['docs/specs', 'docs/plans'],
      ignore: [],
      featureAudit: 'wayfinder/src/feature-audit.json',
      unusedExports: {
        roots: ['src'],
        entries: [
          '**/main.{ts,tsx,js,jsx}',
          '**/index.html',
          '**/vite.config.{ts,mts,js,mjs}',
          '**/vitest.setup.ts',
          '**/test-setup.ts',
          '**/playwright.config.ts',
          '**/eslint.config.{js,mjs}',
          'src/cli/bin.ts',
        ],
        ignore: [],
      },
    },
    features: {
      directory: 'docs/features',
      reviewedAt: '2026-11-22',
      sourceRoots: ['src'],
      // TypeScript 7 alone: the test inventory needs TypeScript 5's compiler API (the proposal's placeholder, as written).
      tests: {
        placeholder: {
          reason: 'The test files cannot be listed: the inventory parses them with the TypeScript 5 compiler API, and this repository resolves typescript 7.0.2, which has none.',
          toFill: 'The repository\'s typescript at 5.x (5.9 or later), then assess-features again, which sets areas.features.tests and maps the tests to features. On TypeScript 7 this stays a placeholder: the kit loads the one package named typescript.',
        },
      },
    },
    api: {
      placeholder: {
        reason: 'Elegant Passwords has no API: the web app runs entirely in the browser and tep runs locally, and no tracked *.json in this repository is an OpenAPI 3 document (an "openapi": "3…" key).',
        toFill: 'Should the product ever serve an API, emit its OpenAPI 3 JSON document, then run assess-api, which sets areas.api.document and builds the consumer registry.',
      },
    },
    'platform-docs': {
      directory: 'docs/platform',
      reviewedAt: '2026-11-22',
    },
    // One deployed environment: GitHub Pages, which .github/workflows/pages.yml publishes on every push to main. The
    // product is a static site with no API, so the build information would be a file the deploy writes beside the app.
    monitor: {
      environments: [
        {
          id: 'pages',
          label: 'GitHub Pages',
          appUrl: 'https://salientform.github.io/elegant-password/',
          apiUrl: 'https://salientform.github.io/elegant-password',
          isDefault: true,
        },
      ],
      buildInfo: {
        path: '/build-info.json',
        response: { sha: 'string', builtAt: 'ISO datetime' },
        sample: { sha: '0000000', builtAt: '2026-11-22T00:00:00Z' },
        placeholder: {
          reason: 'The product is a static site on GitHub Pages with no API, and its deploy (.github/workflows/pages.yml) writes no build-info file yet.',
          toFill: 'Have the deploy write dist/build-info.json with the commit and the build time, then remove this placeholder.',
        },
      },
    },
    about: {
      manifest: 'wayfinder/src/about-manifest.ts',
      prose: 'docs/workspace',
      // The skills directory (skillsDir, default '.agents/skills') and the agent directories linking to each kit skill
      // (skillLinks, default ['.claude/skills']): set them here only where discovery differs from the defaults.
    },
  },
  content: {
    readmes: ['README.md'],
    // Every reviewed markdown file, so each has a document page and is found by search: the root's and docs/'s files,
    // the specs and plans, the Platform Docs pages and the About prose.
    markdown: ['*.md', 'docs/*.md', 'docs/plans/**/*.md', 'docs/platform/*.md', 'docs/specs/**/*.md', 'docs/workspace/*.md'],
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
    // The Features area's catalogue and route mirror, and Audit's feature audit.
    features: ['docs/features/*.md', 'wayfinder/src/product-routes.json'],
    audit: ['wayfinder/src/feature-audit.json'],
    sources: ['wayfinder/src/about-manifest.ts'],
  },
} as const satisfies WorkspaceSettings;
