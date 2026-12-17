// Every test file starts as the web app does: with the bundled catalogue and
// the web app's messages installed (src/lib/catalog.ts), so the core reads the
// same data as the web app and tep. A test that needs another installs it, and
// puts this one back.

import { bundledWeb, useCatalog } from './lib/catalog';

useCatalog(bundledWeb());
