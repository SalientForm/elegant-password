import { useEffect, useReducer, useState, type ReactNode } from 'react';
import { domainsLoaded, loadDomains, type DomainName } from '../lib/catalog';

/**
 * Its children once the catalogue's domains they read are loaded
 * (src/lib/catalog.ts), its fallback until then. Loaded already, it renders
 * the children at once. A domain that fails its check throws its
 * CatalogError from here to the nearest error boundary, the app's error
 * page.
 *
 * It waits in a committed render, never by suspending: a Suspense boundary
 * renders a suspended tree more than once before it commits it (React
 * prerenders it, then renders it again), and the Passwords page's first
 * render does work that must happen once (it moves settings saved under the
 * earlier keys into the configuration, and says which it reset).
 */
export function Needs({ domains, fallback = null, children }: { domains: readonly DomainName[]; fallback?: ReactNode; children: ReactNode }) {
  const loaded = domainsLoaded(domains);
  const [, settled] = useReducer((n: number) => n + 1, 0);
  const [failed, setFailed] = useState<{ error: unknown }>();
  useEffect(() => {
    if (loaded) return undefined;
    let live = true;
    // The same set of names gets the same promise (loadDomains), so pages asking at once load each domain once.
    loadDomains(domains).then(
      () => live && settled(),
      (error: unknown) => live && setFailed({ error }),
    );
    return () => {
      live = false;
    };
  }, [loaded, domains]);
  if (failed) throw failed.error;
  return loaded ? children : fallback;
}
