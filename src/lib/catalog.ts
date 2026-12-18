// The core's one way to its data: the catalogue (src/catalog) a front end
// installed at startup. The core never loads one on its own: the web app
// (src/pages.ts) installs the web's (src/catalog/web.ts), tep
// (src/cli/main.ts, from bin.ts) the bundled one (src/catalog/bundled.ts),
// and the tests' setup file (src/test.setup.ts) the complete one
// (src/catalog/complete.ts), before anything is made. A package user who
// installs none gets the bundled English catalogue: the package's entry
// (index.ts) names it the default.
//
// A catalogue is a base, always there, and domains (the common passwords,
// the rules-text vocabulary, each message file but core.json), each read
// through `domain` once it is loaded. tep, the package and the tests are
// given every domain they offer as files; the web app loads each when the
// first page that needs it is shown (`loadDomains`, src/pages.ts). Reading
// one not yet loaded throws, naming it.
//
// A table built from the data (a key map, a pool, a rank list) goes through
// `derived`, never a module-level constant: a constant is computed when its
// module is imported, before any startup code runs, and would keep the
// catalogue of that moment. `derived` builds it on first use and keeps it
// for the catalogue it was built from, so installing another rebuilds it. A
// table built from a domain reads it in its build, so it is built only once
// the domain is there: a build that throws keeps nothing.

import type { DomainName } from '../catalog/names';
import type { Catalog, DomainData } from '../catalog/schema';
import { domainLoaded, domainOf, loadDomain } from '../catalog/store';

export type { DomainName } from '../catalog/names';
export type { Catalog } from '../catalog/schema';
export { CatalogError, type CatalogDomains, type CatalogProblem, type DomainSource } from '../catalog/store';

let installed: Catalog | undefined;
let fallback: (() => Catalog) | undefined;

/** Install a catalogue (from `loadCatalog`, or a front end's source): from now on the core reads it, and derived tables follow it. */
export function useCatalog(c: Catalog): void {
  installed = c;
}

/** The catalogue read while none is installed: the package's entry names the bundled one. */
export function setDefaultCatalog(load: () => Catalog): void {
  fallback = load;
}

/** Whether there is a catalogue to read: the web app's shell shows before it has one (src/pages.ts installs it). */
export const catalogInstalled = (): boolean => (installed ?? fallback) !== undefined;

let shell: Readonly<Record<string, string>> = {};

/**
 * The shell's messages (`shell.*`, src/catalog/shell.ts), read until a
 * catalogue is installed, which holds the same ones, checked. Only messages
 * that write no number, list or plural can be shown this early: how those
 * are written is the catalogue's.
 */
export function useShellMessages(texts: Readonly<Record<string, string>>): void {
  shell = texts;
}

/** The shell's messages, for src/lib/messages.ts while no catalogue is installed. */
export const shellMessages = () => shell;

/** The installed catalogue, or the default one when none was installed. */
export function catalog(): Catalog {
  const c = installed ?? fallback?.();
  if (!c) throw new Error('No catalogue is installed: a front end installs one at startup (useCatalog), before the core reads it.');
  return c;
}

/**
 * The limits and work budgets (shared/limits.json), read often enough to
 * have an accessor of their own: `limits().maxLength`.
 */
export const limits = () => catalog().shared.limits;

/**
 * A domain's data, from the installed catalogue (or the one given). Throws,
 * naming the domain, when it was not loaded first: a page that reads it
 * lists it in its needs.
 */
export const domain = <N extends DomainName>(name: N, c: Catalog = catalog()): DomainData[N] => domainOf(c, name);

/** Whether every one of these domains of the installed catalogue is loaded. */
export const domainsLoaded = (names: readonly DomainName[], c: Catalog = catalog()): boolean => names.every((name) => domainLoaded(c, name));

/** Each catalogue's loads of a set of domains, by the set's names, so the same set gets the same promise. */
const loads = new WeakMap<Catalog, Map<string, Promise<void>>>();

/**
 * Load domains of the installed catalogue (or the one given): each checked
 * and installed once, whoever asks. The same promise for the same set of
 * names; it settles at once when they are all loaded already, and rejects
 * with the CatalogError of one that fails its check.
 */
export function loadDomains(names: readonly DomainName[], c: Catalog = catalog()): Promise<void> {
  let sets = loads.get(c);
  if (!sets) loads.set(c, (sets = new Map()));
  const key = [...new Set(names)].sort().join(' ');
  let loading = sets.get(key);
  if (!loading) sets.set(key, (loading = Promise.all(names.map((name) => loadDomain(c, name))).then(() => undefined)));
  return loading;
}

/** Tables built so far, by catalogue, then by key. A catalogue no longer installed or held takes its tables with it. */
const tables = new WeakMap<Catalog, Map<string, unknown>>();
/** The last catalogue a table was asked of, and its tables: the core asks in tight loops, nearly always of the same one. */
let last: { catalog: Catalog; built: Map<string, unknown> } | undefined;

/**
 * A table built from the installed catalogue, built once for each
 * catalogue. `key` names it across the whole core ("keyboard.keys"), so
 * two tables never share one.
 */
export function derived<T>(key: string, build: (c: Catalog) => T): T {
  const c = catalog();
  if (last?.catalog !== c) {
    let built = tables.get(c);
    if (!built) tables.set(c, (built = new Map()));
    last = { catalog: c, built };
  }
  const { built } = last;
  let table = built.get(key);
  if (table === undefined && !built.has(key)) built.set(key, (table = build(c)));
  return table as T;
}
