// Tiny storage layer: JSON in and out of localStorage or sessionStorage,
// tolerant of blocked storage (private mode, quota) and bad data. Every
// store has a parse function that turns unknown JSON into a known shape or
// a default, so nothing read from the browser is trusted. Reading and
// writing themselves are in keyValue.ts.

import { maxMadeHintLength } from '../lib/validation';
import { limits } from '../lib/catalog';
import { browserStore, type KeyValueStore } from './keyValue';

export * from './keyValue';

/**
 * Call back when another tab changes `key` in this store, with the new raw
 * value (null when removed). Only the browser's own localStorage tells one
 * tab about another's writes; for any other store this does nothing.
 */
export function watchKey(store: KeyValueStore | undefined, key: string, onChange: (raw: string | null) => void): () => void {
  const local = typeof window === 'undefined' ? undefined : browserStore('local');
  if (!store || store !== local) return () => {};
  const listener = (e: StorageEvent) => {
    if (e.storageArea === local && (e.key === key || e.key === null)) onChange(e.key === null ? null : e.newValue);
  };
  window.addEventListener('storage', listener);
  return () => window.removeEventListener('storage', listener);
}

export const isRecord = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
export const isString = (x: unknown): x is string => typeof x === 'string';
export const isFiniteNumber = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
export const isBoolean = (x: unknown): x is boolean => typeof x === 'boolean';

/** A check of one stored value. */
export type Guard = (x: unknown) => boolean;
/**
 * A record whose `strings` are strings, whose `numbers` are finite numbers
 * and whose `others` each pass their own check: a stored record's shape as
 * data, so every field a reader will touch is checked before it is trusted.
 */
export const shape =
  (strings: readonly string[], numbers: readonly string[], others: Record<string, Guard> = {}): Guard =>
  (x) =>
    isRecord(x) && strings.every((k) => isString(x[k])) && numbers.every((k) => isFiniteNumber(x[k])) && Object.entries(others).every(([k, is]) => is(x[k]));
export const listOf =
  (is: Guard): Guard =>
  (x) =>
    Array.isArray(x) && x.every(is);
export const optional =
  (is: Guard): Guard =>
  (x) =>
    x === undefined || is(x);
/** A string that is one of `o`'s own keys, never a prototype key such as "toString". */
export const keyOf =
  (o: object): Guard =>
  (x) =>
    isString(x) && Object.hasOwn(o, x);

/** The longest hint a stored password carries: the longest the engine makes (its sentence at the cap, and what fitting adds). */
export const maxStoredHint = () => maxMadeHintLength();
// A stored password and its hint, no longer than the app ever makes them. Every stored password is scored as the
// page is drawn, on every load, and text far past these lengths could hold the tab for good.
export const isStoredPassword = (x: unknown): x is string => isString(x) && x !== '' && x.length <= limits().maxLength;
export const isStoredHint = (x: unknown): x is string => isString(x) && x.length <= maxStoredHint();

// Where secrets may be kept in the browser's storage. On GitHub Pages the
// app shares its origin (salientform.github.io) with every other site the
// organisation publishes, and any of them could read that origin's storage.
// So My list and the current batch go to localStorage and sessionStorage
// only on the app's own origin: a local server, or the hosts named at build
// time (VITE_OWN_HOSTS, set by the deploy once the app has a domain).
// Settings hold no secrets and are stored everywhere.

const fromBuild = ((import.meta as { env?: Record<string, string | undefined> }).env?.VITE_OWN_HOSTS ?? '')
  .split(',')
  .map((h) => h.trim().toLowerCase())
  .filter(Boolean);

/** Hosts where the app is on an origin of its own. */
export const OWN_HOSTS: ReadonlySet<string> = new Set(['localhost', '127.0.0.1', '[::1]', ...fromBuild]);

export const isOwnHost = (hostname: string) => OWN_HOSTS.has(hostname.toLowerCase());

/** Whether this page runs on the app's own origin, so secrets may be stored. */
export const isOwnOrigin = () => typeof window !== 'undefined' && isOwnHost(window.location.hostname);
