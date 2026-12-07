/**
 * The Engineering Workspace of Elegant Passwords: the browser half of its Workspace Wayfinder config. One area definition per
 * entry in workspace.config.mts `areas`, in the same order, except API: the kit requires it in the config, but while it
 * is a placeholder (no HTTP API) the header leaves it out, by the user's decision of 2026-12-06. The tep CLI has an area
 * of its own instead, beside where API stands: a second Platform Docs module, under /cli.
 */
import {
  createAboutArea,
  createApiArea,
  createPlatformDocsArea,
  createReadmeArea,
  createWorkspace,
} from '@salientform/workspace-wayfinder';
import { ThemeToggle } from '@salientform/workspace-wayfinder/theme';
import settings from './workspace.config.mts';
import { ABOUT_MANIFEST } from './about-manifest';
import { AUDIT_AREA } from './audit';
import { FEATURES_AREA } from './features';

export { AUDIT_AREA, FEATURES_AREA };
export const README_AREA = createReadmeArea(settings.areas.readme);
export const CLI_AREA = createPlatformDocsArea({ ...settings.areas.cli, slug: 'cli', product: settings.product, icon: TerminalIcon });
export const API_AREA = createApiArea(settings.areas.api);
export const PLATFORM_DOCS_AREA = createPlatformDocsArea({ ...settings.areas['platform-docs'], product: settings.product });

/** Whether the header shows API: only once it is generated from an OpenAPI document. */
const SHOW_API = !('placeholder' in settings.areas.api);

/** The config and About manifest the header and About are built from: API left out of both while it is a placeholder. */
const { api, ...shown } = settings.areas;
const headerSettings = SHOW_API ? settings : { ...settings, areas: shown };
const { api: apiEntry, ...shownManifestAreas } = ABOUT_MANIFEST.areas;
const manifest = SHOW_API ? ABOUT_MANIFEST : { ...ABOUT_MANIFEST, areas: shownManifestAreas };

/** The areas About documents, in header order. */
const DOCUMENTED = [README_AREA, AUDIT_AREA, FEATURES_AREA, CLI_AREA, ...(SHOW_API ? [API_AREA] : []), PLATFORM_DOCS_AREA];
export const ABOUT_AREA = createAboutArea({ ...settings.areas.about, manifest, documented: DOCUMENTED });

export const workspace = createWorkspace(headerSettings, {
  areas: {
    readme: README_AREA,
    audit: AUDIT_AREA,
    features: FEATURES_AREA,
    cli: CLI_AREA,
    ...(SHOW_API ? { api: API_AREA } : {}),
    'platform-docs': PLATFORM_DOCS_AREA,
    about: ABOUT_AREA,
  },
  // The kit's light and dark control, at the right of the header (main.tsx starts the theme it changes). A repository
  // with a theme system of its own passes its own control here instead.
  headerActions: <ThemeToggle />,
});

/** The CLI area's header icon in a narrow window: a terminal prompt, in lucide's stroke style. */
function TerminalIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <polyline points="4 17 10 11 4 5" />
      <line x1="12" x2="20" y1="19" y2="19" />
    </svg>
  );
}
