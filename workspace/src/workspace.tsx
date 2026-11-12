/**
 * The Engineering Workspace of Elegant Passwords: the browser half of its Workspace Wayfinder config. One area definition per
 * entry in workspace.config.mts `areas`, in the same order.
 */
import { createAboutArea, createReadmeArea, createWorkspace } from '@salientform/workspace-wayfinder';
import { ThemeToggle } from '@salientform/workspace-wayfinder/theme';
import settings from './workspace.config.mts';
import { ABOUT_MANIFEST } from './about-manifest';
import { AUDIT_AREA } from './audit';

export { AUDIT_AREA };
export const README_AREA = createReadmeArea(settings.areas.readme);

/** The areas About documents, in header order. */
const DOCUMENTED = [README_AREA, AUDIT_AREA];
export const ABOUT_AREA = createAboutArea({ ...settings.areas.about, manifest: ABOUT_MANIFEST, documented: DOCUMENTED });

export const workspace = createWorkspace(settings, {
  areas: { readme: README_AREA, audit: AUDIT_AREA, about: ABOUT_AREA },
  // The kit's light and dark control, at the right of the header (main.tsx starts the theme it changes). A repository
  // with a theme system of its own passes its own control here instead.
  headerActions: <ThemeToggle />,
});
