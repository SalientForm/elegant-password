// Every test file starts as each front end does: with the bundled catalogue
// installed (src/lib/catalog.ts), so the core reads the same data as the web
// app and tep. A test that needs another installs it, and puts this one back.

import { bundled, useCatalog } from './lib/catalog';

useCatalog(bundled());
