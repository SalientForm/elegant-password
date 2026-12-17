// Every test file starts with the complete catalogue installed
// (src/lib/catalog.ts): the bundled one with every domain given as files, the
// web app's messages among them, so the core reads the same data as the web
// app and tep without waiting for a domain to load. A test that needs another
// installs it, and puts this one back.

import { complete } from './catalog/complete';
import { useCatalog } from './lib/catalog';

useCatalog(complete());
