// @vitest-environment jsdom
//
// Each page's domains (PAGE_NEEDS): what it lists is all it reads, so a page
// shown first, before any other page's domains are loaded, works; the app
// waits for them behind its layout and the loading animation, rendering the
// page once, and a domain that fails its check reaches the error page.

import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import { type ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';
import { BASE_PARTS } from './catalog/base';
import { complete, COMPLETE_DOMAINS } from './catalog/complete';
import { ScoringPage } from './components/ScoringPage';
import { loadCatalog } from './catalog/load';
import { domainsLoaded, useCatalog, type CatalogDomains, type DomainName } from './lib/catalog';
import { loadPage, PAGE_NEEDS } from './pages';
import { buildCliPrompt } from './prompts/cliPrompt';
import { buildSpecPrompt } from './prompts/specPrompt';

afterEach(() => {
  cleanup();
  useCatalog(complete());
  vi.restoreAllMocks();
});
beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  window.location.hash = '';
});

const NAMES = Object.keys(COMPLETE_DOMAINS) as DomainName[];

/** Render what may suspend: in an awaited act, so React retries it when what it waits for arrives. */
const renderAwaited = async (ui: ReactNode) => {
  await act(async () => {
    render(ui);
  });
};

/**
 * The web app's catalogue as a page finds it when shown first: the base and the web's messages, these domains loaded
 * as well, and every other one a loader that is never called (or calls `other`).
 */
function onlyLoaded(names: readonly DomainName[], other: (name: DomainName) => Promise<unknown> = () => new Promise(() => {})) {
  const domains: CatalogDomains = {};
  for (const name of NAMES) domains[name] = name === 'messages.web' || name === 'messages.shell' || names.includes(name) ? COMPLETE_DOMAINS[name as keyof typeof COMPLETE_DOMAINS] : () => other(name);
  const c = loadCatalog(BASE_PARTS, domains);
  useCatalog(c);
  return c;
}

describe('each page\'s needs', () => {
  it('suffice for the Scoring page', () => {
    onlyLoaded(PAGE_NEEDS.scoring);
    render(<ScoringPage />);
    expect(screen.getAllByRole('heading', { level: 2 })).toHaveLength(3);
  });

  it('suffice for the Fun page\'s two prompts', () => {
    onlyLoaded(PAGE_NEEDS.fun);
    expect(buildSpecPrompt()).toMatch(/^# Build "Elegant Passwords"/);
    expect(buildCliPrompt().length).toBeGreaterThan(1000);
  });

  it('suffice for the Passwords page to make its first suggestions', { timeout: 30_000 }, async () => {
    onlyLoaded(PAGE_NEEDS.main);
    await renderAwaited(<App />);
    await waitFor(() => expect(screen.queryAllByRole('article').length).toBeGreaterThan(0), { timeout: 20_000 });
  });

  it('leave out the domains only another page reads', () => {
    expect(PAGE_NEEDS.main).not.toContain('messages.scoringPage');
    expect(PAGE_NEEDS.main).not.toContain('messages.prompts');
    expect(PAGE_NEEDS.scoring).not.toContain('messages.prompts');
  });
});

describe('a page while it loads', () => {
  const loader = () => document.getElementById('loader')!;
  beforeEach(() => {
    document.body.insertAdjacentHTML('beforeend', '<div id="loader"></div>'); // as index.html has it
  });
  afterEach(() => loader().remove());

  it('keeps the layout and the loading animation showing until its domains are in, then shows itself, rendered once', { timeout: 30_000 }, async () => {
    // Settings under an earlier key move into the configuration in the Passwords page's first render: were it rendered
    // twice, the second would find them moved and lose the notice of what it reset.
    window.localStorage.setItem('elegant-passwords:requirements:v1', JSON.stringify({ minLength: 'x' }));
    let resolve!: () => void;
    const ready = new Promise<void>((r) => (resolve = r));
    onlyLoaded([], (name) => ready.then(() => COMPLETE_DOMAINS[name as keyof typeof COMPLETE_DOMAINS]));
    await renderAwaited(<App />);
    expect(screen.getByRole('navigation', { name: 'Pages' })).toBeTruthy();
    expect(screen.getByRole('status').textContent).toBe('Loading…');
    expect(loader().hidden).toBe(false);
    expect(screen.queryByLabelText('Sentence')).toBeNull();
    await act(async () => resolve());
    await screen.findByLabelText('Sentence', undefined, { timeout: 20_000 });
    expect(loader().hidden).toBe(true);
    expect(screen.queryByText('Loading…')).toBeNull();
    expect(screen.getByText(/^Some saved settings could not be used/)).toBeTruthy();
  });

  it('is drawn at once, with no animation, when it was loaded before', { timeout: 30_000 }, async () => {
    await loadPage('main');
    render(<App />);
    expect(screen.getByLabelText('Sentence')).toBeTruthy();
    expect(loader().hidden).toBe(true);
  });

  it('gives way to the error page, naming the file and the path, when a domain fails its check', { timeout: 30_000 }, async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    onlyLoaded([], (name) => Promise.resolve(name === 'commonPasswords' ? { ...COMPLETE_DOMAINS.commonPasswords, passwords: ['a', 'a'] } : COMPLETE_DOMAINS[name as keyof typeof COMPLETE_DOMAINS]));
    await renderAwaited(<App />);
    const alert = await screen.findByRole('alert', undefined, { timeout: 20_000 });
    expect(alert.textContent).toContain('languages/en/common-passwords.json at passwords[1]: "a" is on the list twice');
    expect(loader().hidden).toBe(true);
  });
});

describe('a page shown first', () => {
  it('loads its domains on the way: the Scoring page, straight from #/scoring', { timeout: 30_000 }, async () => {
    window.location.hash = '#/scoring';
    const loading = vi.fn((name: DomainName) => Promise.resolve(COMPLETE_DOMAINS[name as keyof typeof COMPLETE_DOMAINS]));
    onlyLoaded([], loading);
    await renderAwaited(<App />);
    await screen.findByRole('heading', { level: 2, name: 'Strength, Raw and bits' }, { timeout: 20_000 });
    expect(domainsLoaded(PAGE_NEEDS.scoring)).toBe(true);
    expect(loading.mock.calls.map(([name]) => name)).not.toContain('messages.prompts');
  });
});
