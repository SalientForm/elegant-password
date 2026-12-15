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
  // The workspace's dev port, inside the repository's block 4270-4279 (never a framework default). The kit requires a
  // preview port too: one-off servers take ports above 11000, the block shifted by 10000, and are not in the hub's
  // manifest (~/.claude/CLAUDE.md). Nothing here runs it (no preview script); WW-30 in the kit's TODO list.
  ports: { dev: 4274, preview: 14275 },
  // The hosts the dev and preview servers answer besides localhost: Tailscale Serve proxies 4274 to the tailnet.
  allowedHosts: ['.ts.net'],
  // Areas in header order: all six, always. An area the repository cannot support yet is a placeholder that says why
  // and what would fill it (see the onboarding skill, §2).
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
    // No HTTP API, so a placeholder. The kit shows it in the header until it can leave an absent area out (WW-24 in
    // the kit's TODO list), and has no CLI area yet (WW-23): the tep pages in docs/cli/ are document pages until then.
    api: {
      placeholder: {
        reason:
          'Elegant Passwords has no HTTP API: it runs in the browser and the tep CLI (docs/cli/), and its package is a library (the Library feature), so there is no OpenAPI document.',
        toFill: 'Add an HTTP API with an OpenAPI 3 JSON document, then run assess-api.',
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
