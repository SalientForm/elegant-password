/**
 * The Engineering Workspace of Elegant Passwords: the data half of its Workspace Wayfinder config. Plain values only: Vite, the
 * browser and plain node (the check scripts, through the root package.json `wayfinder.config`) all load it. Every
 * setting is documented in the kit's declarations, workspace/node_modules/@salientform/workspace-wayfinder/dist/settings.d.ts.
 */
import type { WorkspaceSettings } from '@salientform/workspace-wayfinder';

export default {
  title: 'Elegant Passwords Workspace',
  product: 'Elegant Passwords',
  repository: { url: 'https://github.com/SalientForm/elegant-password', branch: 'main' },
  // How `wayfinder sync` renders the app: with Tailwind v4 where the repository's apps build with it (the onboarding
  // skill, §1), else with the kit's compiled stylesheet.
  app: { tailwind: false },
  // The workspace's one port, its dev server's, assigned at setup from the repository's port rules (never a framework
  // default) and registered wherever the repository registers its ports. wayfinder() serves on it. It may be the name
  // of a variable in the files `env` lists, where the repository keeps its ports in its environment (the onboarding skill, §1).
  ports: { dev: 4274 },
  // The hosts the dev server answers besides localhost: Tailscale Serve proxies 4274 to the tailnet.
  allowedHosts: ['.ts.net'],
  // The product, on its own dev server: Features' routes link into it. The build of the workspace is not deployed.
  origins: { product: { port: 4270 } },
  // An area that does not apply here, with the reason (the onboarding skill, §2).
  absentAreas: {
    api: 'Elegant Passwords has no HTTP API: it runs in the browser and in the tep command line, and its package is a library.',
  },
  // Areas in header order. One the repository could fill and has not yet is a placeholder that says why and what would
  // fill it.
  areas: {
    readme: {
      collection: 'readmes',
      // The READMEs beside the code hold the detail the root README points to.
      sections: [
        { title: 'Source', prefix: 'src/' },
        { title: 'Packages', prefix: 'packages/' },
        { title: 'Tests', prefix: 'e2e/' },
      ],
      description: 'The repository README and the READMEs beside the code, rendered from source.',
    },
    audit: {
      // The folder of the review files and their index.
      reviews: 'docs/reviews',
      // The roadmap, the TODO list and the architecture document, all required, in the kit's formats (the document-repo
      // skill writes them). The first two say in their headers which prefix, kinds, areas and sources they use.
      roadmap: 'docs/ROADMAP.md',
      todo: 'docs/TODO.md',
      architecture: 'docs/ARCHITECTURE.md',
      specDirs: ['docs/specs', 'docs/plans'],
      // The dead-code sweep: the core and its two front ends. The entries are the kit's defaults and the files a build,
      // a test runner or the package loads by name.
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
          'src/lib/zxcvbnEntry.ts',
          'src/styles.css',
          'src/test.setup.ts',
        ],
        // The sweep misses the use of changedOptions in src/lib/index.ts, and would report it each time.
        ignore: ['src/lib/config/resolve.ts'],
      },
      featureAudit: 'workspace/src/feature-audit.json',
    },
    features: {
      directory: 'docs/features',
      reviewedAt: '2026-12-29',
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
    'platform-docs': {
      directory: 'docs/platform',
      reviewedAt: '2026-12-29',
    },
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
      manifest: 'workspace/src/about-manifest.ts',
      prose: 'workspace/prose',
      // The skills directory (skillsDir, default '.agents/skills') and the agent directories linking to each kit skill
      // (skillLinks, default ['.claude/skills']): set them here only where discovery differs from the defaults.
    },
  },
  // The route mirror: the app's three hash pages, read by the hooks file from src/pages.ts.
  productRoutes: 'workspace/src/product-routes.json',
  content: {
    readmes: ['README.md', 'src/**/README.md', 'packages/**/README.md', 'e2e/**/README.md'],
    // Every reviewed markdown file, so each has a document page and is found by search: the root's and docs/'s files,
    // the specs and plans, the About prose. Add a pattern for any other reviewed file (a package's own docs, say).
    markdown: [
      '*.md',
      'docs/*.md',
      'docs/cli/*.md',
      'docs/platform/*.md',
      'docs/specs/**/*.md',
      'docs/plans/**/*.md',
      'workspace/prose/*.md',
    ],
    // The skills directory's real files: Vite's glob does not follow the agent directories' links. And the two
    // package.json files About reads the check script from: the root's runs the workspace folder's.
    skills: [
      '.agents/skills/{assess-*,document-repo,roadmap,spec-and-plan,todo,wayfinder-onboard}/SKILL.md',
      '.agents/skills/{assess-*,document-repo,roadmap,spec-and-plan,todo,wayfinder-onboard}/scripts/*.mjs',
      '.agents/skills/{assess-*,document-repo,roadmap,spec-and-plan,todo,wayfinder-onboard}/REPOSITORY.md',
      'package.json',
      'workspace/package.json',
    ],
    // The reviews folder: every markdown file, and each dot-directory it holds by a pattern naming it, since a glob
    // enters a dot-directory only where its pattern names one (the skills directory's review lands in
    // docs/reviews/.agents/skills/).
    reviews: ['docs/reviews/**/*.md', 'docs/reviews/.agents/**/*.md'],
    // The feature catalogue and the route mirror.
    features: ['docs/features/*.md', 'workspace/src/product-routes.json'],
    // The feature audit.
    audit: ['workspace/src/feature-audit.json'],
    sources: ['workspace/src/about-manifest.ts'],
  },
} as const satisfies WorkspaceSettings;
