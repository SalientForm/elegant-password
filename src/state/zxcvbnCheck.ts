// Runs the zxcvbn library on a password, here in this browser, and reads
// the result (src/lib/zxcvbnReading.ts). zxcvbn and its word lists are about 800 kB, so they load
// only when the first password needs a reading.

import { readingOf, type ZxcvbnReading } from '../lib/zxcvbnReading';
import { timed } from './slow';

export type ZxcvbnCheck = (password: string) => Promise<ZxcvbnReading>;

export const checkWithZxcvbn: ZxcvbnCheck = async (password) => {
  const { default: zxcvbn } = await import('zxcvbn');
  const result = timed("zxcvbn's reading", () => zxcvbn(password)); // the library call alone, not its lazy load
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
