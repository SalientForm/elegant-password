// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ErrorBoundary, Startup } from './App';
import { CatalogError } from './lib/catalog';

afterEach(cleanup);

function Bomb({ explode }: { explode: boolean }) {
  if (explode) throw new Error('kaboom');
  return <p>fine</p>;
}

describe('ErrorBoundary', () => {
  it('shows the error and a way out instead of a blank page', () => {
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => {});
    const reset = vi.fn();
    render(
      <ErrorBoundary onReset={reset}>
        <Bomb explode />
      </ErrorBoundary>,
    );
    expect(screen.getByRole('alert').textContent).toContain('kaboom');
    expect(screen.getByRole('main').contains(screen.getByRole('alert'))).toBe(true); // the page's one landmark holds it
    fireEvent.click(screen.getByRole('button', { name: /reload/i }));
    expect(reset).toHaveBeenCalled();
    quiet.mockRestore();
  });

  it('renders children when nothing throws', () => {
    render(
      <ErrorBoundary>
        <Bomb explode={false} />
      </ErrorBoundary>,
    );
    expect(screen.getByText('fine')).toBeTruthy();
  });

  it('shows the error page in place of the app when the catalogue failed its check at startup', () => {
    const reload = vi.fn();
    vi.stubGlobal('location', { ...window.location, reload });
    render(<Startup failed={new CatalogError([{ file: 'languages/en/language.json', path: 'locale', message: 'expected a string' }])} />);
    expect(screen.getByRole('alert').textContent).toContain('languages/en/language.json at locale: expected a string');
    expect(screen.getByRole('heading', { name: 'Something went wrong' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Reload the page' })); // nothing of the session to forget: the app never ran
    expect(reload).toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
});
