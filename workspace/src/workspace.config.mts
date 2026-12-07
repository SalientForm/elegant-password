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
  // The hosts the dev and preview servers answer besides localhost: Tailscale Serve proxies 4274 to the tailnet.
  allowedHosts: ['.ts.net'],
  // Areas in header order: the kit's six, always, and the repository's CLI. An area the repository cannot support yet is
  // a placeholder that says why and what would fill it (see the onboarding skill, §2).
  areas: {
    readme: {
      collection: 'readmes',
      // The READMEs beside the code hold the detail the root README points to.
      sections: [
        { title: 'Source', prefix: 'src/' },
        { title: 'Tests', prefix: 'e2e/' },
      ],
      description: 'The repository README and the READMEs beside the code, rendered from source.',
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
      directory: 'docs/features',
      reviewedAt: '2026-12-06',
      // The product code: the app's pages and components, its state, the library and the tep CLI.
      sourceRoots: ['src'],
      tests: {
        // The runners' globs narrowed to the directories that hold tests: a bare `**` also walks the other branches'
        // checkouts in .worktrees/.
        include: ['e2e/**/*.spec.ts', 'src/**/*.test.{ts,tsx}', 'scripts/**/*.test.mjs'],
        infrastructure: [
          // The layout of the shared core and its two front ends: what each directory may import.
          'src/boundaries.test.ts',
          // The build's content security policy (build/csp.ts), outside the product's source.
          'src/lib/csp.test.ts',
          // The GitHub workflows' shape: CI and the Pages deploy.
          'src/workflows.test.ts',
        ],
      },
    },
    // The tep command line: one markdown page per command, rendered by a second Platform Docs module under /cli. Beside
    // API in the header order, which the header leaves out (workspace.tsx) while the repository has no HTTP API.
    cli: {
      title: 'CLI',
      description: 'The tep command line: installing it, its commands and flags, its config file and its exit codes.',
      directory: 'docs/cli',
      reviewedAt: '2026-12-06',
    },
    // Kept because the kit requires every area in the config (its About check), but not shown: workspace.tsx leaves an
    // API placeholder out of the header, by the user's decision of 2026-12-06.
    api: {
      placeholder: {
        reason:
          'Elegant Passwords has no HTTP API: it runs in the browser and the tep CLI (the CLI area), and its package is a library (the Library feature), so there is no OpenAPI document.',
        toFill: 'Add an HTTP API with an OpenAPI 3 JSON document, then run assess-api and add the area back to the header.',
      },
    },
    'platform-docs': {
      directory: 'docs/platform',
      reviewedAt: '2026-12-06',
    },
    about: {
      manifest: 'workspace/src/about-manifest.ts',
      prose: 'docs/workspace',
    },
  },
  // The route mirror: the app's three hash pages, read by the hooks file from src/App.tsx.
  productRoutes: 'workspace/src/product-routes.json',
  content: {
    readmes: ['README.md', 'src/**/README.md', 'e2e/**/README.md'],
    // Every reviewed markdown file, so each has a document page and is found by search: the root's and docs/'s files,
    // the CLI and Platform Docs pages, the specs and plans, the About prose.
    markdown: [
      '*.md',
      'docs/*.md',
      'docs/cli/*.md',
      'docs/plans/**/*.md',
      'docs/platform/*.md',
      'docs/specs/**/*.md',
      'docs/workspace/*.md',
    ],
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
    features: ['docs/features/*.md', 'workspace/src/product-routes.json'],
    sources: ['workspace/src/about-manifest.ts'],
  },
} as const satisfies WorkspaceSettings;
