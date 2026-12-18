import { useEffect, useReducer, useState, type ReactNode } from 'react';
import { loadedPage, loadPage, type Page, type PageCode } from '../pages';

interface Props<P extends Page> {
  page: P;
  /** Shown until the page is loaded. */
  fallback: ReactNode;
  /** Draws the page, given its component. */
  children: (code: PageCode<P>) => ReactNode;
}

/**
 * A page, once its code and the data it reads are loaded (src/pages.ts), and
 * the fallback until then. Loaded already, the page is drawn at once. What
 * fails to load is thrown from here to the nearest error boundary, the app's
 * error page.
 *
 * It waits in a committed render, never by suspending: a Suspense boundary
 * renders a suspended tree more than once before it commits it (React
 * prerenders it, then renders it again), and the Passwords page's first
 * render does work that must happen once (it moves settings saved under the
 * earlier keys into the configuration, and says which it reset).
 */
export function Needs<P extends Page>({ page, fallback, children }: Props<P>) {
  const code = loadedPage(page);
  const loaded = code !== undefined;
  const [, settled] = useReducer((n: number) => n + 1, 0);
  const [failed, setFailed] = useState<{ error: unknown }>();
  useEffect(() => {
    if (loaded) return undefined;
    let live = true;
    loadPage(page).then(
      () => live && settled(),
      (error: unknown) => live && setFailed({ error }),
    );
    return () => {
      live = false;
    };
  }, [loaded, page]);
  if (failed) throw failed.error;
  return code ? children(code) : fallback;
}
