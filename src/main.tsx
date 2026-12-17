import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { PAGE_NEEDS, pageFromHash, Startup } from './App';
import { installScrollbars } from './components/scrollbars';
import { refusesFrame, showFramedNotice } from './frameGuard';
import { webCatalog } from './catalog/web';
import { loadDomains, useCatalog } from './lib/catalog';
import './styles.css';

// The catalogue first (src/lib/catalog.ts): the core reads its data from it. Its base and the web's messages come with
// this file; one that fails its check shows the error page, naming the file and the path of the problem, in place of
// the app. The domains the Passwords page and the page asked for need start loading at once, before the first render,
// so they arrive while it paints; a page that finds one missing waits for it (<Needs>), and one that fails its check
// reaches the error page from there.
let failed: Error | undefined;
try {
  useCatalog(webCatalog());
  for (const page of new Set(['main', pageFromHash()] as const)) loadDomains(PAGE_NEEDS[page]).catch(() => undefined);
} catch (e) {
  failed = e instanceof Error ? e : new Error(String(e));
}

const root = document.getElementById('root')!;

// Framed by another page, the built app mounts nothing (src/frameGuard.ts).
if (refusesFrame(import.meta.env.PROD)) {
  showFramedNotice(root, window.location.href);
} else {
  installScrollbars();
  createRoot(root).render(
    <StrictMode>
      <Startup failed={failed} />
    </StrictMode>,
  );
}
