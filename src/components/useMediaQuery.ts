import { useCallback, useSyncExternalStore } from 'react';

/** At 1100 px and below there is no room for three columns: two stay open (Suggestions and one outer column) and the third shrinks to a button. */
export const MEDIUM = '(max-width: 1100px)';
/** At 800 px and below only one column stays open; the other two shrink to a button each. */
export const NARROW = '(max-width: 800px)';
/** At 600 px and below (phones) the open column takes the whole width under a bar of tabs. */
export const PHONE = '(max-width: 600px)';
/** A touch screen (a coarse pointer): where selecting text is hard, so a Copy button is offered. */
export const TOUCH = '(pointer: coarse)';

/** Whether a media query matches, kept up to date. False where matchMedia is unavailable. */
export function useMediaQuery(query: string): boolean {
  const subscribe = useCallback(
    (notify: () => void) => {
      const mql = window.matchMedia?.(query);
      mql?.addEventListener('change', notify);
      return () => mql?.removeEventListener('change', notify);
    },
    [query],
  );
  return useSyncExternalStore(subscribe, () => window.matchMedia?.(query).matches ?? false);
}
