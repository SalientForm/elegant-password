// The user's own list of chosen passwords: each entry is the password and
// its hint, what the zxcvbn library said about it when it was added, and the
// configuration that made it. Everything else shown about an entry is
// scored cold from the password and hint alone, so an entry reads the same
// today and in a year; the zxcvbn reading is kept so it is never worked out
// again, and the configuration is never read for scoring. Stored in
// localStorage, in this browser only.
//
// Each change is made to the list as stored, read again just before the
// write, so two tabs adding at once both keep their entry (withListLock).

import type { Config } from '../lib/config/json';
import { entryConfig } from './configStore';
import { ZXCVBN_ESTIMATOR, type ZxcvbnReading } from '../lib/zxcvbnReading';
import { isZxcvbnLabel } from '../lib/readings';
import { attempt, browserStore, isRecord, isStoredHint, isStoredPassword, parseJson, readJson, shape, writeJson, type KeyValueStore } from './storage';

export const SELECTED_KEY = 'elegant-passwords:selected:v1';

export interface SelectedEntry {
  password: string;
  hint: string;
  /** What zxcvbn says (src/lib/zxcvbnReading.ts), worked out once when the entry was added. Absent until then. */
  zxcvbn?: ZxcvbnReading;
  /**
   * The configuration that made it (src/lib/config/json.ts), saved when it
   * was added from a card. Absent for an entry saved before configurations
   * were, and for one whose configuration fails the check.
   */
  config?: Config;
}

// A reading by another estimator is worked out again.
const isReading = shape(['crackTime', 'checkedAt'], ['fill', 'guessesLog10', 'score'], { label: isZxcvbnLabel, estimator: (e) => e === ZXCVBN_ESTIMATOR }) as (x: unknown) => x is ZxcvbnReading;
/** The reading's own fields, in the order they are stored; anything else saved with it is left behind. */
const parseZxcvbn = (x: unknown): ZxcvbnReading | undefined =>
  isReading(x) ? { label: x.label, crackTime: x.crackTime, fill: x.fill, guessesLog10: x.guessesLog10, score: x.score, estimator: x.estimator, checkedAt: x.checkedAt } : undefined;

/** The stored list, dropping anything malformed, any password or hint longer than the app makes them, and any repeated password. */
export function parseSelected(raw: unknown): SelectedEntry[] {
  if (!Array.isArray(raw)) return [];
  const out: SelectedEntry[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    if (!isRecord(item) || !isStoredPassword(item.password) || !isStoredHint(item.hint)) continue;
    if (seen.has(item.password)) continue;
    seen.add(item.password);
    const zxcvbn = parseZxcvbn(item.zxcvbn);
    const config = entryConfig(item.config);
    out.push({ password: item.password, hint: item.hint, ...(zxcvbn ? { zxcvbn } : {}), ...(config ? { config } : {}) });
  }
  return out;
}

/** The list with an entry added at the end; a password already listed is left as it was. */
export function withEntry(list: readonly SelectedEntry[], entry: SelectedEntry): SelectedEntry[] {
  return list.some((e) => e.password === entry.password) ? [...list] : [...list, entry];
}

export function withoutEntry(list: readonly SelectedEntry[], password: string): SelectedEntry[] {
  return list.filter((e) => e.password !== password);
}

/** The list with a zxcvbn reading kept on the entry for that password, if it is still listed. */
export function withReading(list: readonly SelectedEntry[], password: string, zxcvbn: ZxcvbnReading): SelectedEntry[] {
  return list.map((e) => (e.password === password ? { ...e, zxcvbn } : e));
}

export const loadSelected = (store: KeyValueStore | undefined) => parseSelected(readJson(store, SELECTED_KEY));
export const saveSelected = (store: KeyValueStore | undefined, list: readonly SelectedEntry[]) => writeJson(store, SELECTED_KEY, list);

export type ListEdit = (list: readonly SelectedEntry[]) => SelectedEntry[];

/** Called under the list lock. A failed read leaves the queue pending too. */
export function persistListEdits(store: KeyValueStore | undefined, edits: readonly ListEdit[]): SelectedEntry[] | undefined {
  if (!store) return undefined;
  return attempt(() => {
    const next = edits.reduce((list, edit) => edit(list), parseSelected(parseJson(store.getItem(SELECTED_KEY))));
    return saveSelected(store, next) ? next : undefined;
  }, undefined);
}

/** Serialize a change with other tabs using the same browser store. */
export function withListLock(store: KeyValueStore | undefined, change: () => void, unavailable: () => void): void {
  if (store && typeof window !== 'undefined' && store === browserStore('local')) {
    if (!navigator.locks) return unavailable();
    void navigator.locks.request(SELECTED_KEY, change).catch(unavailable);
  } else {
    change();
  }
}
