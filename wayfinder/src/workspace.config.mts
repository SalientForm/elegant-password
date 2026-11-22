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
  // Elegant Passwords' block is 4270-4279 (the machine's port table): 4274 and 4275 are the workspace's.
  ports: { dev: 4274, preview: 4275 },
  // The product's own dev server (pnpm dev, 4270). The workspace is never deployed beside it, so a build shows no link.
  links: [{ label: 'Elegant Passwords', port: 4270 }],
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
      phaseKinds: ['feature'],
      todo: 'docs/TODO.md',
      todoAreas: ['app', 'repo', 'core', 'cli'],
      // Who asked (Dossier, the user), an audit finding (audit:L16, audit:2026-10-20), or an idea.
      todoSources: ['idea', 'dossier', 'user', 'audit:', 'feature-audit:'],
      architecture: 'docs/ARCHITECTURE.md',
      specDirs: ['docs/specs', 'docs/plans'],
      ignore: [],
      // The feature audit (assess-feature-audit) and its dead-code sweep.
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
      tests: {
        placeholder: {
          reason: 'The test files cannot be listed: the inventory parses them with the TypeScript 5 compiler API, and this repository resolves typescript 7.0.2, which has none.',
          toFill: 'Install typescript 5 (5.9 or later 5.x) beside the kit, then run assess-features again: it sets areas.features.tests and maps the tests to features.',
        },
      },
    },
    api: {
      placeholder: {
        reason: 'Elegant Passwords has no API: the web app runs entirely in the browser and makes no network request (build/csp.ts allows none), tep is a local command line, and no tracked *.json file is an OpenAPI 3 document.',
        toFill: 'Should the product gain an HTTP API, emit its OpenAPI 3 JSON document, then run assess-api, which sets areas.api.document and builds the consumer registry.',
      },
    },
    'platform-docs': {
      directory: 'docs/platform',
      reviewedAt: '2026-11-22',
    },
    monitor: {
      // The product is a static site: GitHub Pages (.github/workflows/pages.yml) and the local dev server. It has no API,
      // so apiUrl is where the app itself is served, and the build-info "endpoint" would be a file its build writes.
      environments: [
        {
          id: 'pages',
          label: 'GitHub Pages',
          appUrl: 'https://salientform.github.io/elegant-password/',
          apiUrl: 'https://salientform.github.io/elegant-password',
          isDefault: true,
        },
        { id: 'local', label: 'Local dev', appUrl: 'http://127.0.0.1:4270/', apiUrl: 'http://127.0.0.1:4270' },
      ],
      buildInfo: {
        path: '/build-info.json',
        response: { sha: 'string', builtAt: 'ISO datetime' },
        sample: { sha: '6b320f7', builtAt: '2026-11-22T15:36:04Z' },
        placeholder: {
          reason: 'The app is a static site with no API, and neither its build (vite.config.ts) nor the deploy (.github/workflows/pages.yml) writes a build-info file.',
          toFill: 'Have the build write build-info.json (the commit sha and the build time) into dist/, then remove this placeholder.',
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
  // The route mirror: the product's hash routes, built by assess-features from the hooks file's productRoutes.
  productRoutes: 'wayfinder/src/product-routes.json',
  content: {
    readmes: ['README.md'],
    // Every reviewed markdown file outside the other collections, so each has a document page and is found by search:
    // the document set and docs/'s own files, the specs and plans, the Platform Docs pages and the About prose.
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
    // The feature catalogue.
    features: ['docs/features/*.md'],
    // The feature audit and the route mirror.
    audit: ['wayfinder/src/feature-audit.json', 'wayfinder/src/product-routes.json'],
    sources: ['wayfinder/src/about-manifest.ts'],
  },
} as const satisfies WorkspaceSettings;
