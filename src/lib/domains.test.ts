// A catalogue's domains: loaded once, whoever asks, each checked as it is
// installed; read before it is loaded, a clear error naming it; held by the
// catalogue, so installing another leaves each one's own.

import { afterEach, describe, expect, it, vi } from 'vitest';
import { BASE_PARTS } from '../catalog/base';
import { complete, COMPLETE_DOMAINS } from '../catalog/complete';
import { loadCatalog } from '../catalog/load';
import { CatalogError, catalog, domain, domainsLoaded, loadDomains, useCatalog, type CatalogDomains } from './catalog';
import { commonPasswordCount, commonRank } from './common';
import { has, plain } from './messages';
import { parseRuleText } from './ruleText';

afterEach(() => useCatalog(complete()));

/** A loader of a domain's file, counting its calls, resolving on the next turn as a dynamic import() does. */
const loader = (files: unknown) => vi.fn(() => Promise.resolve(files));

/** The bundled base with the web's messages as files and every other domain a counting loader (or the ones given). */
function lazily(over: CatalogDomains = {}) {
  const loaders = {
    commonPasswords: loader(COMPLETE_DOMAINS.commonPasswords),
    ruleText: loader(COMPLETE_DOMAINS.ruleText),
    'messages.config': loader(COMPLETE_DOMAINS['messages.config']),
    'messages.scoringPage': loader(COMPLETE_DOMAINS['messages.scoringPage']),
  };
  const c = loadCatalog(BASE_PARTS, { 'messages.web': COMPLETE_DOMAINS['messages.web'], ...loaders, ...over });
  return { c, loaders };
}

describe('loading domains', () => {
  it('loads each domain once, whoever asks: the same promise for the same names, in any order, and none for those loaded', async () => {
    const { c, loaders } = lazily();
    useCatalog(c);
    expect(domainsLoaded(['messages.web'])).toBe(true);
    expect(domainsLoaded(['commonPasswords'])).toBe(false);
    const first = loadDomains(['commonPasswords', 'ruleText']);
    expect(loadDomains(['ruleText', 'commonPasswords'])).toBe(first);
    expect(loadDomains(['commonPasswords', 'ruleText', 'commonPasswords'])).toBe(first);
    const one = loadDomains(['commonPasswords']);
    await Promise.all([first, one]);
    expect(loaders.commonPasswords).toHaveBeenCalledOnce();
    expect(loaders.ruleText).toHaveBeenCalledOnce();
    expect(loaders['messages.config']).not.toHaveBeenCalled();
    expect(domainsLoaded(['commonPasswords', 'ruleText'])).toBe(true);
    expect(loadDomains(['commonPasswords', 'ruleText'])).toBe(first);
    await loadDomains(['commonPasswords', 'messages.web']);
    expect(loaders.commonPasswords).toHaveBeenCalledOnce();
  });

  it('resolves at once for domains given as files, without calling a loader', async () => {
    useCatalog(complete());
    await expect(loadDomains(['commonPasswords', 'messages.prompts'])).resolves.toBeUndefined();
  });

  it('throws a clear error when the code reads a domain before it is loaded, and reads it once it is', async () => {
    const { c } = lazily();
    useCatalog(c);
    expect(() => domain('commonPasswords')).toThrow('The commonPasswords domain was not loaded before use: a page that needs it must load it first (loadDomains).');
    expect(() => commonRank('password')).toThrow(/commonPasswords domain was not loaded/);
    expect(() => parseRuleText('At least 8 characters')).toThrow(/ruleText domain was not loaded/);
    await loadDomains(['commonPasswords', 'ruleText']);
    // A table built from a domain is built once it is there, not kept from the failed first try.
    expect(commonRank('password')).toBe(1);
    expect(commonPasswordCount()).toBe(10_001);
    expect(parseRuleText('At least 8 characters').rules).toEqual({ minLength: 8 });
  });

  it('finds a message file loaded after the first message was read', async () => {
    const { c } = lazily();
    useCatalog(c);
    expect(plain('web.copy.label')).toBe('Copy');
    expect(plain('core.common.problem', { rank: 1, count: 2 })).toMatch(/common/);
    expect(() => plain('scoringPage.strength.heading')).toThrow('The messages.scoringPage domain was not loaded before use: a page that needs it must load it first (loadDomains).');
    expect(() => has('scoringPage.strength.heading')).toThrow(/not loaded/);
    await loadDomains(['messages.scoringPage']);
    expect(has('scoringPage.strength.heading')).toBe(true);
    expect(has('scoringPage.noSuchMessage')).toBe(false);
    expect(has('nofile.x')).toBe(false);
  });

  it('refuses a domain the catalogue does not offer, as tep\'s offers no web messages', async () => {
    const { c } = lazily();
    useCatalog(c);
    expect(() => plain('prompts.spec.title')).toThrow('The messages.prompts domain is not part of this catalogue: this front end does not offer it.');
    await expect(loadDomains(['messages.prompts'])).rejects.toThrow('The messages.prompts domain is not part of this catalogue: this front end does not offer it.');
  });

  it('rejects with the CatalogError of a domain that fails its check, naming its file and path, and installs nothing', async () => {
    const { c } = lazily({ commonPasswords: loader({ ...COMPLETE_DOMAINS.commonPasswords, passwords: ['a', 'b', 'a'] }) });
    useCatalog(c);
    const loading = loadDomains(['commonPasswords', 'ruleText']);
    await expect(loading).rejects.toBeInstanceOf(CatalogError);
    await expect(loading).rejects.toMatchObject({ file: 'languages/en/common-passwords.json', path: 'passwords[2]', message: expect.stringContaining('"a" is on the list twice') });
    expect(domainsLoaded(['commonPasswords'])).toBe(false);
    expect(domainsLoaded(['ruleText'])).toBe(true); // the others load all the same
    expect(loadDomains(['commonPasswords', 'ruleText'])).toBe(loading); // and the failure stays: the files will not change
  });

  it('freezes what it installs', async () => {
    const { c } = lazily();
    await loadDomains(['commonPasswords'], c);
    expect(Object.isFrozen(domain('commonPasswords', c).passwords)).toBe(true);
  });

  it('keeps each catalogue\'s domains its own: loading one\'s leaves another\'s alone, and installing another back finds them loaded', async () => {
    const one = lazily();
    const two = lazily();
    useCatalog(one.c);
    await loadDomains(['commonPasswords']);
    useCatalog(two.c);
    expect(domainsLoaded(['commonPasswords'])).toBe(false);
    expect(() => commonRank('password')).toThrow(/not loaded/);
    useCatalog(one.c);
    expect(catalog()).toBe(one.c);
    expect(commonRank('password')).toBe(1);
    expect(two.loaders.commonPasswords).not.toHaveBeenCalled();
  });
});
