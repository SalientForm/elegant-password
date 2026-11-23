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
  // The product's own dev server (pnpm dev), in the header beside the areas. Never served beside the workspace, so no path.
  links: [{ label: 'Elegant Passwords', port: 4270 }],
  // Areas in header order: all seven, always. An area the repository cannot support yet is a placeholder that says why
  // and what would fill it (see the onboarding skill, §2): make each reason true here, or replace the placeholder with
  // the area's settings.
  // The product's route mirror, built by assess-features from the hooks file's productRoutes.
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
      phaseKinds: ['feature', 'infrastructure', 'migration'],
      todo: 'docs/TODO.md',
      todoAreas: ['core', 'app', 'repo', 'cli'],
      todoSources: ['idea', 'dossier', 'user', 'audit', 'feature-audit:'],
      architecture: 'docs/ARCHITECTURE.md',
      specDirs: ['docs/specs', 'docs/plans'],
      // The feature audit and its dead-code sweep, from assess-feature-audit's first run.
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
      },
    },
    features: {
      directory: 'docs/features',
      reviewedAt: '2026-11-23',
      sourceRoots: ['src'],
      // TypeScript 7 alone: the kit's test inventory needs TypeScript 5's compiler API (see assess-features' REPOSITORY.md).
      tests: {
        placeholder: {
          reason: 'The test files cannot be listed: the inventory parses them with the TypeScript 5 compiler API, and this repository resolves typescript 7.0.2, which has none.',
          toFill: 'Move the repository to typescript 5.x (5.9 or later) and run assess-features again, which sets areas.features.tests and maps the tests to features. On TypeScript 7 it stays a placeholder: the kit loads the one package named typescript.',
        },
      },
    },
    api: {
      placeholder: {
        reason: 'No OpenAPI 3 JSON document was found: Elegant Passwords is a browser app whose policy refuses every connection (build/csp.ts) and a local command line (tep), neither serving nor calling an HTTP API, and no tracked *.json has an openapi field.',
        toFill: 'Should the product gain an HTTP API, emit its OpenAPI 3 JSON document, then run assess-api, which sets areas.api.document and builds the consumer registry.',
      },
    },
    // A page per header tab of the product (Passwords, Scoring, Fun), drafted by assess-platform-docs's first run.
    'platform-docs': {
      directory: 'docs/platform',
      reviewedAt: '2026-11-23',
    },
    // The product is a static site on GitHub Pages (.github/workflows/pages.yml), with no API: the build-info path is on
    // the site's own origin, and no build writes that file yet.
    monitor: {
      environments: [
        {
          id: 'pages',
          label: 'GitHub Pages',
          appUrl: 'https://salientform.github.io/elegant-password/',
          apiUrl: 'https://salientform.github.io',
          isDefault: true,
        },
      ],
      buildInfo: {
        path: '/elegant-password/build-info.json',
        response: { sha: 'string', builtAt: 'ISO datetime' },
        sample: { sha: '0000000000000000000000000000000000000000', builtAt: '2026-11-23T00:00:00Z' },
        placeholder: {
          reason: 'The Pages build (.github/workflows/pages.yml) publishes dist/ with no build-info file: nothing records which commit is deployed.',
          toFill: 'Have the Pages build write dist/build-info.json with the commit\'s sha and the build time, then remove this placeholder.',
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
  // The files the areas read, as assess-workspace's first run proposed them: a file no collection covers stops the
  // workspace at load.
  content: {
    readmes: ['README.md'],
    // Every reviewed markdown file, so each has a document page and is found by search: the root's and docs/'s files,
    // the specs and plans, the Platform Docs pages, the About prose.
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
    // The feature catalogue and the route mirror.
    features: ['docs/features/*.md', 'wayfinder/src/product-routes.json'],
    // The feature audit.
    audit: ['wayfinder/src/feature-audit.json'],
    sources: ['wayfinder/src/about-manifest.ts'],
  },
} as const satisfies WorkspaceSettings;
