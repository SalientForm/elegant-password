import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Startup } from './App';
import { installScrollbars } from './components/scrollbars';
import { refusesFrame, showFramedNotice } from './frameGuard';
import { bundledWeb, useCatalog } from './lib/catalog';
import './styles.css';

// The catalogue first (src/lib/catalog.ts): the core reads its data from it. One that fails its check shows the
// error page, naming the file and the path of the problem, in place of the app.
let failed: Error | undefined;
try {
  useCatalog(bundledWeb());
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
