import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { SHELL_MESSAGES } from './catalog/shell';
import { syncLoader } from './components/loader';
import { installScrollbars } from './components/scrollbars';
import { refusesFrame, showFramedNotice } from './frameGuard';
import { useShellMessages } from './lib/catalog';
import { loadPage, pageFromHash } from './pages';

// The shell's words come with this file; the catalogue the core reads is checked and installed behind it
// (src/pages.ts), and one that fails its check reaches the error page from the page that needed it.
useShellMessages(SHELL_MESSAGES);

const root = document.getElementById('root')!;

// Framed by another page, the built app mounts nothing (src/frameGuard.ts).
if (refusesFrame(import.meta.env.PROD)) {
  showFramedNotice(root, window.location.href);
  syncLoader();
} else {
  // The page asked for and the Passwords page behind it start loading before the first render, so they arrive while it
  // paints. A failure is met by the page that waits for it (<Needs>).
  for (const page of new Set([pageFromHash(), 'main'] as const)) loadPage(page).catch(() => undefined);
  installScrollbars();
  createRoot(root).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}
