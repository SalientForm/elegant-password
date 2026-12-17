// @vitest-environment jsdom
//
// Each page's domains (PAGE_NEEDS): what it lists is all it reads, so a page
// shown first, before any other page's domains are loaded, works; <Needs>
// waits for them behind the loading notice, mounting the page once, and a
// domain that fails its check reaches the error page.

import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import { useState, type ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App, ErrorBoundary, PAGE_NEEDS } from './App';
import { BASE_PARTS } from './catalog/base';
import { complete, COMPLETE_DOMAINS } from './catalog/complete';
import { Needs } from './components/Needs';
import { ScoringPage } from './components/ScoringPage';
import { domainsLoaded, loadCatalog, useCatalog, type CatalogDomains, type DomainName } from './lib/catalog';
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
  for (const name of NAMES) domains[name] = name === 'messages.web' || names.includes(name) ? COMPLETE_DOMAINS[name as keyof typeof COMPLETE_DOMAINS] : () => other(name);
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

describe('<Needs>', () => {
  it('shows the fallback until its domains load, then its children, rendered once', async () => {
    let resolve!: () => void;
    const ready = new Promise<void>((r) => (resolve = r));
    onlyLoaded([], (name) => ready.then(() => COMPLETE_DOMAINS[name as keyof typeof COMPLETE_DOMAINS]));
    const mounts = vi.fn();
    const Child = () => {
      useState(mounts);
      return <p>ready</p>;
    };
    await renderAwaited(
      <Needs domains={['commonPasswords', 'messages.scoringPage']} fallback={<p>waiting</p>}>
        <Child />
      </Needs>,
    );
    expect(screen.getByText('waiting')).toBeTruthy();
    await act(async () => resolve());
    await screen.findByText('ready');
    expect(domainsLoaded(['commonPasswords', 'messages.scoringPage'])).toBe(true);
    // Its children are rendered once, in the render that commits them: a first render with work of its own (the
    // Passwords page moves earlier settings into the configuration) does it once.
    expect(mounts).toHaveBeenCalledOnce();
  });

  it('renders its children at once when its domains are loaded', () => {
    render(
      <Needs domains={['commonPasswords']}>
        <p>ready</p>
      </Needs>,
    );
    expect(screen.getByText('ready')).toBeTruthy();
  });

  it('shows the error page, naming the file and the path, when a domain fails its check', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    onlyLoaded([], (name) => Promise.resolve(name === 'commonPasswords' ? { ...COMPLETE_DOMAINS.commonPasswords, passwords: ['a', 'a'] } : COMPLETE_DOMAINS[name as keyof typeof COMPLETE_DOMAINS]));
    await renderAwaited(
      <ErrorBoundary>
        <Needs domains={['commonPasswords']} fallback={<p>waiting</p>}>
          <p>ready</p>
        </Needs>
      </ErrorBoundary>,
    );
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('languages/en/common-passwords.json at passwords[1]: "a" is on the list twice');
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
