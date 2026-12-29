/**
 * The Engineering Workspace of Elegant Passwords: the browser half of its Workspace Wayfinder config. One area definition per
 * entry in workspace.config.mts `areas`, in the same order. The same lines serve an area and its placeholder: filling an
 * area changes the config and the About manifest, never this file. An area in `absentAreas` has no line here.
 *
 * Every file of this app but the config, the hooks file, the About manifest and the registries is written by
 * `wayfinder sync` from the kit's templates, and the next sync undoes an edit to one: change the config instead.
 */
import {
  createAboutArea,
  createPlatformDocsArea,
  createPrescriptionsArea,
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
export const PLATFORM_DOCS_AREA = createPlatformDocsArea({ ...settings.areas['platform-docs'], product: settings.product });
export const PRESCRIPTIONS_AREA = createPrescriptionsArea({ ...settings.areas.prescriptions, about: settings.areas.about });

/** The areas About documents, in header order. */
const DOCUMENTED = [
  README_AREA,
  AUDIT_AREA,
  FEATURES_AREA,
  PLATFORM_DOCS_AREA,
  PRESCRIPTIONS_AREA,
];
export const ABOUT_AREA = createAboutArea({ ...settings.areas.about, manifest: ABOUT_MANIFEST, documented: DOCUMENTED });

export const workspace = createWorkspace(settings, {
  areas: {
    readme: README_AREA,
    audit: AUDIT_AREA,
    features: FEATURES_AREA,
    'platform-docs': PLATFORM_DOCS_AREA,
    prescriptions: PRESCRIPTIONS_AREA,
    about: ABOUT_AREA,
  },
  // The kit's light and dark control, at the right of the header (main.tsx starts the theme it changes).
  headerActions: <ThemeToggle />,
});
