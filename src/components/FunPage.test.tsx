// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { downloadText, FunPage, renderSpec, REVOKE_DELAY_MS } from './FunPage';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

beforeEach(() => {
  vi.useFakeTimers();
  Object.defineProperty(URL, 'createObjectURL', { value: vi.fn(() => 'blob:fake'), configurable: true });
  Object.defineProperty(URL, 'revokeObjectURL', { value: vi.fn(), configurable: true });
});

describe('Fun page download', () => {
  it('does not revoke the download URL until the browser has had time to start the download', () => {
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    downloadText('# hello', 'spec.md');
    expect(click).toHaveBeenCalledOnce();
    expect(URL.createObjectURL).toHaveBeenCalledOnce();
    expect(URL.revokeObjectURL).not.toHaveBeenCalled();
    vi.advanceTimersByTime(REVOKE_DELAY_MS - 1);
    expect(URL.revokeObjectURL).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:fake');
  });

  it('renders the spec with copy and download controls', () => {
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    render(<FunPage />);
    expect(screen.getByText(/Build "Elegant Passwords"/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Download/ }));
    expect(click).toHaveBeenCalledOnce();
    expect((click.mock.contexts[0] as HTMLAnchorElement).download).toBe('elegant-passwords-spec.md');
    expect(screen.getByRole('button', { name: 'Copy prompt' })).toBeTruthy();
  });

  it('offers the app prompt first, then the command line prompt, each with its own download', () => {
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    render(<FunPage />);
    const tabs = screen.getAllByRole('tab');
    expect(tabs.map((t) => t.textContent)).toEqual(['1. The web app', '2. The command line']);
    expect(tabs[0]!.getAttribute('aria-selected')).toBe('true');
    fireEvent.click(tabs[1]!);
    expect(screen.getByText(/Build "tep", the Elegant Passwords command line/)).toBeTruthy();
    expect(screen.queryByText(/Build "Elegant Passwords"/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Download/ }));
    expect((click.mock.contexts[0] as HTMLAnchorElement).download).toBe('tep-cli-spec.md');
  });
});

describe('Fun page headings', () => {
  it('draws a prompt one heading level under the page, so the page keeps one title: "#" is a level-2 heading, "##" level 3, "###" level 4', () => {
    expect(renderSpec('# Build it\n\nHow.\n\n## 1. Principles\n\n### In short\n')).toBe('<h2>Build it</h2>\n<p>How.</p>\n<h3>1. Principles</h3>\n<h4>In short</h4>\n');
  });

  it('shows each prompt under its own title as a level-2 heading with its numbered sections beneath, and no level-1 heading', () => {
    render(<FunPage />);
    const levels = (level: number) => screen.getAllByRole('heading', { level }).map((h) => h.textContent);
    expect(screen.queryAllByRole('heading', { level: 1 })).toEqual([]); // the app's title, in the header, is the page's
    expect(levels(2)).toEqual(['Rebuild this app from two prompts', 'Build "Elegant Passwords"']);
    expect(levels(3).slice(0, 2)).toEqual(['How this app was made', '1. Principles']);
    fireEvent.click(screen.getAllByRole('tab')[1]!);
    expect(levels(2)).toEqual(['Rebuild this app from two prompts', 'Build "tep", the Elegant Passwords command line']);
    expect(levels(3).slice(0, 2)).toEqual(['How this app was made', '1. Principles']);
  });

  it('is the main landmark of its page', () => {
    render(<FunPage />);
    expect(within(screen.getByRole('main')).getByRole('heading', { name: 'Rebuild this app from two prompts' })).toBeTruthy();
  });
});

describe('Fun page development stats', () => {
  it('shows tokens, models, lines of code, time in development and commits', () => {
    render(<FunPage />);
    const stats = screen.getByRole('region', { name: 'How this app was made' });
    for (const label of ['Estimated tokens used', 'Estimated cost over the API', /LLM models? used/, 'Lines of code', 'Time in development', 'Commits']) {
      expect(within(stats).getByText(label)).toBeTruthy();
    }
    expect(within(stats).getByText(/Claude/, { selector: 'dd:not(.hint)' })).toBeTruthy();
  });
});
