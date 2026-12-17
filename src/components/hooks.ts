// The small hooks and helpers the components share: listening for events,
// Enter in a field, the media queries, one shared ResizeObserver, and the
// press-twice confirm.

import { useCallback, useState, useSyncExternalStore } from 'react';

/** Listen for an event on `target`; returns the function that stops listening. */
export function listen<E extends Event = Event>(target: EventTarget, type: string, handler: (e: E) => void, options?: AddEventListenerOptions): () => void {
  target.addEventListener(type, handler as EventListener, options);
  return () => target.removeEventListener(type, handler as EventListener, options);
}

/** A key handler that makes Enter do `act` and nothing else: no line break, and never "Submit changes". An Enter that accepts an IME candidate is the composition's. */
export const onEnter = (act: () => void) => (e: React.KeyboardEvent) => {
  if (e.key !== 'Enter' || e.nativeEvent.isComposing) return;
  e.preventDefault();
  e.stopPropagation();
  act();
};

/** What a field of plain text switches off: the browser's completion, correction, capitals and spelling marks. */
export const PLAIN_TEXT = { autoComplete: 'off', autoCorrect: 'off', autoCapitalize: 'off', spellCheck: false } as const;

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
      return mql ? listen(mql, 'change', notify) : () => {};
    },
    [query],
  );
  return useSyncExternalStore(subscribe, () => window.matchMedia?.(query).matches ?? false);
}

/**
 * One ResizeObserver for the whole app. Every card in a batch wants to know
 * when its width changes, and a window drag resizes them all at once; one
 * observer delivers that in a single callback instead of one per card.
 * Where ResizeObserver does not exist (jsdom), nothing is observed.
 */
const callbacks = new Map<Element, () => void>();
let observer: ResizeObserver | undefined;

/** Call `onResize` whenever `el` changes size; returns the function that stops watching. */
export function observeResize(el: Element, onResize: () => void): () => void {
  if (typeof ResizeObserver === 'undefined') return () => {};
  observer ??= new ResizeObserver((entries) => {
    for (const entry of entries) callbacks.get(entry.target)?.();
  });
  callbacks.set(el, onResize);
  observer.observe(el);
  return () => {
    callbacks.delete(el);
    observer?.unobserve(el);
  };
}

/**
 * A button that does something that cannot be undone on its second click:
 * the first click arms it, and moving off it disarms it. Returns whether it
 * is armed, and the handlers to spread on the button.
 */
export function useConfirm(act: () => void) {
  const [armed, setArmed] = useState(false);
  const onClick = () => {
    if (armed) act();
    setArmed(!armed);
  };
  return { armed, onClick, onBlur: () => setArmed(false) };
}
