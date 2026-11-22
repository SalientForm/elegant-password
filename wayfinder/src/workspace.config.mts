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
  // This repository's block is 4270-4279 (the machine's port table, ~/.claude/CLAUDE.md): the product's dev server is
  // 4270 and its preview 4271, Playwright's targets 4272 and 4273.
  ports: { dev: 4274, preview: 4275 },
  // The product's own dev server, beside the workspace in development. Never built beside it (the product deploys alone
  // to GitHub Pages), so no `path`.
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
      phaseKinds: ['feature', 'infrastructure', 'migration'],
      todo: 'docs/TODO.md',
      // core: src/lib, the shared engine; app: the web app; cli: tep; repo: the repository and its tooling.
      todoAreas: ['app', 'repo', 'core', 'cli'],
      // Who asked: Dossier v1 (the core's first consumer), the user, an audit of the repository (audit:<date>), or an idea.
      todoSources: ['idea', 'dossier', 'user', 'audit:', 'feature-audit:'],
      architecture: 'docs/ARCHITECTURE.md',
      specDirs: ['docs/specs', 'docs/plans'],
      // The feature audit and its dead-code sweep, set by assess-feature-audit's first run.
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
      reviewedAt: '2026-11-22',
      sourceRoots: ['src'],
      // The repository is on TypeScript 7 alone, whose package has no compiler API for the test inventory.
      tests: {
        placeholder: {
          reason:
            'The test files cannot be listed: the inventory parses them with the TypeScript 5 compiler API, and this repository resolves typescript 7.0.2, which has none.',
          toFill:
            'The repository\'s typescript at 5.x (5.9 or later), then assess-features again, which sets areas.features.tests and maps the tests to features. On TypeScript 7 this stays a placeholder: the kit loads the one package named typescript.',
        },
      },
      // No coverage: no test config writes a json-summary report, so the kit shows the coverage as a placeholder.
    },
    api: {
      placeholder: {
        reason:
          'Elegant Passwords has no API: it runs entirely in the browser (and the tep command line), its built page allows no network at all (build/csp.ts), and no tracked JSON file is an OpenAPI 3 document.',
        toFill:
          'Should the product ever gain an API, emit its OpenAPI 3 JSON document, then run assess-api, which sets areas.api.document and builds the consumer registry.',
      },
    },
    'platform-docs': {
      // One page per item of the product's navigation (src/App.tsx's PAGES), drafted by assess-platform-docs.
      directory: 'docs/platform',
      reviewedAt: '2026-11-22',
    },
    monitor: {
      // The product is deployed to GitHub Pages by .github/workflows/pages.yml, at the Pages path below unless the
      // repository variable PAGES_DOMAIN gives it a domain of its own; and served locally by `pnpm dev`. It is a static
      // site with no API, so each environment's "API" is the site itself, where a build-info file would be published.
      environments: [
        {
          id: 'github-pages',
          label: 'GitHub Pages',
          appUrl: 'https://salientform.github.io/elegant-password/',
          apiUrl: 'https://salientform.github.io/elegant-password',
          isDefault: true,
        },
        { id: 'local', label: 'Local dev server', appUrl: 'http://127.0.0.1:4270/', apiUrl: 'http://127.0.0.1:4270' },
      ],
      buildInfo: {
        path: '/build-info.json',
        response: { sha: 'string', builtAt: 'ISO datetime' },
        sample: { sha: '0000000', builtAt: '2026-11-22T00:00:00Z' },
        placeholder: {
          reason:
            'The product publishes no build information: the Pages build (.github/workflows/pages.yml) writes only the app and an optional CNAME into dist/.',
          toFill:
            'Have the build write dist/build-info.json with the commit sha and the build time, then remove this placeholder.',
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
  // The route mirror, built by assess-features from the hooks file's productRoutes (src/App.tsx's PAGES table).
  productRoutes: 'wayfinder/src/product-routes.json',
  content: {
    readmes: ['README.md'],
    // Every reviewed markdown file, so each has a document page and is found by search: the root's and docs/'s files,
    // the specs and plans, the About prose. Add a pattern for any other reviewed file (a package's own docs, say).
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
