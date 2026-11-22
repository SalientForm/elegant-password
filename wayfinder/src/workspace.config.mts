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
  // 4274 and 4275 are in this repository's block of the machine's port table, 4270-4279 (4270-4273 are the product's).
  ports: { dev: 4274, preview: 4275 },
  // The product's own dev server (pnpm dev, 4270), linked from the header. Its deployed copy is on GitHub Pages, another
  // origin, which a header link cannot name.
  links: [{ label: 'Elegant Passwords', port: 4270, path: '/' }],
  // Areas in header order: all seven, always. An area the repository cannot support yet is a placeholder that says why
  // and what would fill it (see the onboarding skill, §2): make each reason true here, or replace the placeholder with
  // the area's settings.
  // The route mirror: the product's hash routes and its page links, built by assess-features from the hooks file's
  // productRoutes hook (src/App.tsx's PAGES).
  productRoutes: 'wayfinder/src/product-routes.json',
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
      // The roadmap uses `feature` today; `infrastructure` and `migration` stay for the work it will plan (assess-audit's
      // REPOSITORY.md).
      phaseKinds: ['feature', 'infrastructure', 'migration'],
      todo: 'docs/TODO.md',
      todoAreas: ['app', 'repo', 'core', 'cli'],
      todoSources: ['idea', 'dossier', 'user', 'audit', 'feature-audit:'],
      architecture: 'docs/ARCHITECTURE.md',
      specDirs: ['docs/specs', 'docs/plans'],
      ignore: [],
      // The feature audit and its dead-code sweep (assess-feature-audit). src/cli/bin.ts is tep's entry, which
      // tsdown.config.ts builds and nothing imports.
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
      // The test inventory parses test files with the TypeScript 5 compiler API; this repository is on TypeScript 7
      // alone, whose package has none (assess-features' REPOSITORY.md holds the globs to set once it can run).
      tests: {
        placeholder: {
          reason: 'The test files cannot be listed: the inventory parses them with the TypeScript 5 compiler API, and this repository installs only TypeScript 7 (typescript 7.0.2), whose package has none.',
          toFill: 'Install typescript 5 beside TypeScript 7 for the workspace alone, then run assess-features, which sets areas.features.tests from its proposal and maps the tests to features.',
        },
      },
    },
    api: {
      placeholder: {
        reason: 'No OpenAPI 3 JSON document is tracked (no tracked *.json declares "openapi": "3…"), and Elegant Passwords has no API to describe: the web app runs entirely in the browser and makes no network request (its Content-Security-Policy, build/csp.ts, allows none).',
        toFill: 'Should the product gain an API, emit its OpenAPI 3 JSON document, then run assess-api, which sets areas.api.document and builds the consumer registry.',
      },
    },
    'platform-docs': {
      directory: 'docs/platform',
      reviewedAt: '2026-11-22',
    },
    monitor: {
      placeholder: {
        reason: 'The app is deployed as static files to GitHub Pages (.github/workflows/pages.yml), with no API and no build-info endpoint for Monitor to call: the build writes no file naming its commit.',
        toFill: 'Have the Pages build publish a build-info file (its commit and build time), then set areas.monitor.environments to the Pages address and buildInfo to that file\'s path and fields.',
      },
    },
    about: {
      manifest: 'wayfinder/src/about-manifest.ts',
      prose: 'docs/workspace',
      // The skills directory (skillsDir, default '.agents/skills') and the agent directories linking to each kit skill
      // (skillLinks, default ['.claude/skills']): set them here only where discovery differs from the defaults.
    },
  },
  // The content manifest, as assess-workspace's first run proposed it: every file an area reads, by collection.
  content: {
    readmes: ['README.md'],
    // Every other reviewed markdown file, so each has a document page and is found by search.
    markdown: ['docs/*.md', 'docs/plans/**/*.md', 'docs/platform/*.md', 'docs/specs/**/*.md', 'docs/workspace/*.md'],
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
    features: ['docs/features/*.md'],
    audit: ['wayfinder/src/feature-audit.json', 'wayfinder/src/product-routes.json'],
    sources: ['wayfinder/src/about-manifest.ts'],
  },
} as const satisfies WorkspaceSettings;
