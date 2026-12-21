// Each catalogue's domains: where each comes from, those installed and those
// on their way. loadCatalog (load.ts) puts them here with the check each must
// pass, so reading one, or waiting for one, needs neither the checks nor zod:
// the core's accessor (src/lib/catalog.ts) imports this file, never load.ts.

import type { DomainName } from './names';
import type { Catalog, DomainData } from './schema';

/**
 * A domain's source: its file's contents, checked and installed with the
 * base, or a loader that resolves to them (a dynamic import(), so a bundler
 * puts the file in a chunk of its own), called when the domain is first
 * loaded (`loadDomain`). A loader is the one function; a file's contents
 * never are.
 */
export type DomainSource = unknown;

/** The domains a catalogue offers, by name. A domain left out is not part of the catalogue: tep has no web messages. */
export type CatalogDomains = Partial<Record<DomainName, DomainSource>>;

/** A problem in one file: the file, the path within it ("" for the whole file), and what is wrong. */
export interface CatalogProblem {
  file: string;
  path: string;
  message: string;
}

/** A catalogue that failed its check. Its message names every problem; `file` and `path` are the first one's. */
export class CatalogError extends Error {
  readonly file: string;
  readonly path: string;

  constructor(readonly problems: readonly CatalogProblem[]) {
    super(`The configuration library is not valid: ${problems.map((p) => `${p.file}${p.path ? ` at ${p.path}` : ''}: ${p.message}`).join('; ')}.`);
    this.name = 'CatalogError';
    this.file = problems[0]?.file ?? '';
    this.path = problems[0]?.path ?? '';
  }
}

/** A catalogue's domains. */
interface Domains {
  readonly sources: CatalogDomains;
  readonly installed: Map<DomainName, unknown>;
  readonly loading: Map<DomainName, Promise<void>>;
  /** What a domain's file gives once checked, frozen; throws a CatalogError when it fails. */
  readonly check: (name: DomainName, files: unknown) => unknown;
}

/** Each catalogue's domains. They belong to the catalogue, so installing another (a test's) leaves this one's alone. */
const domainsOf = new WeakMap<Catalog, Domains>();

/** Give a catalogue its domains: their sources, those already checked, and the check for the rest. */
export function holdDomains(catalog: Catalog, sources: CatalogDomains, installed: Map<DomainName, unknown>, check: Domains['check']): void {
  domainsOf.set(catalog, { sources: { ...sources }, installed, loading: new Map(), check });
}

/** The catalogue's domains, or an error for one that loadCatalog did not make. */
function storeOf(catalog: Catalog): Domains {
  const store = domainsOf.get(catalog);
  if (!store) throw new Error('This catalogue was not made by loadCatalog, so it has no domains.');
  return store;
}

/** Whether the catalogue offers a domain: from its files or a loader. */
export const offersDomain = (catalog: Catalog, name: DomainName): boolean => storeOf(catalog).sources[name] !== undefined;

/** Whether a domain of the catalogue is installed: checked and ready to read. */
export const domainLoaded = (catalog: Catalog, name: DomainName): boolean => storeOf(catalog).installed.has(name);

/**
 * A domain's data. Throws, naming the domain, when it is not installed: the
 * code that reads it runs before the page that needs it loaded it, a bug in
 * the code (the page's needs leave it out), never in the data.
 */
export function domainOf<N extends DomainName>(catalog: Catalog, name: N): DomainData[N] {
  const store = storeOf(catalog);
  if (!store.installed.has(name)) {
    throw new Error(
      store.sources[name] === undefined
        ? `The ${name} domain is not part of this catalogue: this front end does not offer it.`
        : `The ${name} domain was not loaded before use: a page that needs it must load it first (loadDomains).`,
    );
  }
  return store.installed.get(name) as DomainData[N];
}

/**
 * Load a domain of the catalogue: call its loader, check what it gives and
 * install it. The same promise for every call with the catalogue and the
 * domain, settled at once for a domain already installed; it rejects with
 * the CatalogError of a domain that fails its check (and stays rejected:
 * the files will not change), or an Error for a domain the catalogue does
 * not offer.
 */
export function loadDomain(catalog: Catalog, name: DomainName): Promise<void> {
  const store = storeOf(catalog);
  let loading = store.loading.get(name);
  if (!loading) {
    const source = store.sources[name];
    loading = store.installed.has(name)
      ? Promise.resolve()
      : typeof source !== 'function'
        ? Promise.reject(new Error(`The ${name} domain is not part of this catalogue: this front end does not offer it.`))
        : Promise.resolve()
            .then(source as () => Promise<unknown>)
            .then((files) => void store.installed.set(name, store.check(name, files)));
    store.loading.set(name, loading);
  }
  return loading;
}
