// Runs the zxcvbn library on a password, here in this browser, and reads
// the result (src/lib/zxcvbnReading.ts). zxcvbn and its word lists are about 800 kB, so they load
// only when the first password needs a reading.

import { useEffect, useState } from 'react';
import { plain } from '../lib/messages';
import { readingOf, type ZxcvbnReading } from '../lib/zxcvbnReading';
import { timed } from './slow';

export type ZxcvbnCheck = (password: string) => Promise<ZxcvbnReading>;

export const checkWithZxcvbn: ZxcvbnCheck = async (password) => {
  const { default: zxcvbn } = await import('zxcvbn');
  const result = timed(plain('web.slow.zxcvbn'), () => zxcvbn(password)); // the library call alone, not its lazy load
  return readingOf(result, password);
};

// Readings of passwords on screen (cards, the typing test), kept for the visit so a card shown again is not
// worked out again. My list keeps its own readings in storage. Cleared at a size, like the scoring caches.
const CACHE_LIMIT = 500;
const cache = new Map<string, Promise<ZxcvbnReading>>();

export const clearReadingCache = () => cache.clear();

export function cachedReading(password: string): Promise<ZxcvbnReading> {
  let reading = cache.get(password);
  if (!reading) {
    if (cache.size >= CACHE_LIMIT) cache.clear();
    reading = checkWithZxcvbn(password);
    reading.catch(() => { if (cache.get(password) === reading) cache.delete(password); }); // a failed load is tried again next time
    cache.set(password, reading);
  }
  return reading;
}

/** A zxcvbn reading as a badge shows it: the reading, still being worked out, or not available. */
export type ZxcvbnState = ZxcvbnReading | 'pending' | 'failed';

/**
 * What the zxcvbn library says about a password, worked out in this browser
 * (above). A reading already kept with the password
 * (a My list entry) is used as it is.
 */
export function useZxcvbn(password: string | undefined, kept?: ZxcvbnReading): ZxcvbnState | undefined {
  const [state, setState] = useState<{ password: string; reading: ZxcvbnState } | undefined>();
  useEffect(() => {
    if (password === undefined || kept) {
      setState(undefined);
      return;
    }
    let live = true;
    cachedReading(password).then(
      (reading) => live && setState({ password, reading }),
      () => live && setState({ password, reading: 'failed' }),
    );
    return () => {
      live = false;
    };
  }, [password, kept]);
  if (password === undefined) return undefined;
  if (kept) return kept;
  return state?.password === password ? state.reading : 'pending';
}
