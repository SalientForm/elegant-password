// Reading and writing the browser's storage, and forgetting this tab's
// session. Apart from storage.ts, whose checks need the core: the error page
// (src/App.tsx) must offer its way out before, or without, any of that.

export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/** An in-memory store, for tests and for browsers that block storage. */
export function memoryStore(): KeyValueStore {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => void map.set(key, value),
    removeItem: (key) => void map.delete(key),
  };
}

/** What `work` returns, or `otherwise` when it throws: storage that is blocked or full, JSON that is not. */
export function attempt<T>(work: () => T, otherwise: T): T {
  try {
    return work();
  } catch {
    return otherwise;
  }
}

/** The browser's localStorage or sessionStorage, or undefined when it cannot be used. */
export const browserStore = (kind: 'local' | 'session') => attempt<KeyValueStore | undefined>(() => (kind === 'local' ? globalThis.localStorage : globalThis.sessionStorage), undefined);

export const parseJson = (raw: string | null) => attempt<unknown>(() => (raw === null ? undefined : JSON.parse(raw)), undefined);

/** Parsed JSON under `key`, or undefined when missing, malformed or blocked. */
export const readJson = (store: KeyValueStore | undefined, key: string) => attempt<unknown>(() => store && parseJson(store.getItem(key)), undefined);

/** Write a value as JSON; false when storage is blocked or full. */
export const writeJson = (store: KeyValueStore | undefined, key: string, value: unknown) =>
  attempt(() => {
    store?.setItem(key, JSON.stringify(value));
    return !!store;
  }, false);

/** Remove a key; when that fails there is nothing to do, as it will not persist either way. */
export const removeKey = (store: KeyValueStore | undefined, key: string) => attempt<void>(() => store?.removeItem(key), undefined);

// This tab's session, by key (sessionStore.ts reads and writes them): the batch, and the mark on one being made.
export const SESSION_KEY = 'elegant-passwords:session:v1';
export const RUNNING_KEY = 'elegant-passwords:running:v1';

/** Forget the session: its record, and the mark on a batch it never finished. */
export function clearSession(store: KeyValueStore | undefined): void {
  removeKey(store, SESSION_KEY);
  removeKey(store, RUNNING_KEY);
}
