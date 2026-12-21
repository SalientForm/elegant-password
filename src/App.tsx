// The shell: the header, the navigation, the phone bar and the error page.
// It is the web app's first file, so it shows while everything else loads:
// it imports no page, no data and nothing that needs them (boundaries.test.ts
// holds it to that). Each page loads behind it (src/pages.ts).

import { Component, useEffect, useLayoutEffect, useRef, useState, type ErrorInfo, type ReactNode } from 'react';
import { columnTabs, type Column } from './components/columns';
import { IconButton, Tabs } from './components/controls';
import { listen, PHONE, useMediaQuery } from './components/hooks';
import { MenuIcon } from './components/icons';
import { holdLoader, syncLoader } from './components/loader';
import { Message } from './components/Message';
import { Needs } from './components/Needs';
import { plain } from './lib/messages';
import { pageFromHash, PAGES, type Page } from './pages';
import { browserStore, clearSession } from './state/keyValue';

/** The error page's way out: forget this tab's stored session (a bad record there would only crash again) and reload. */
const forgetAndReload = () => {
  clearSession(browserStore('session'));
  window.location.reload();
};

const LICENSE_URL = 'https://github.com/SalientForm/elegant-password/blob/main/LICENSE';

const pageLabel = (id: Page) => plain(`shell.page.${id}`);

export function App() {
  const [page, setPage] = useState<Page>(pageFromHash);
  const [column, setColumn] = useState<Column>('suggestions');
  const phone = useMediaQuery(PHONE);
  useEffect(() => listen(window, 'hashchange', () => setPage(pageFromHash())), []);
  useLayoutEffect(syncLoader, []); // index.html shows the animation until now; from here a page that is loading does

  return (
    <ErrorBoundary onReset={forgetAndReload}>
      <div className="app">
        {/* The header: the title area and the three primary tabs (on a phone the tabs fold into the bar below, which sticks on its own). */}
        <header className="app-header">
          <div className="header-inner">
            <div className="topbar">
              <div className="topbar-text">
                <h1>{plain('shell.app.title')}</h1>
                {/* One line for the whole app, the same on every page. */}
                <p className="tagline">{plain('shell.app.description')}</p>
              </div>
              <div className="credits">
                <span className="brand">
                  <Message id="shell.app.brand" />
                </span>
                <a className="license" href={LICENSE_URL} target="_blank" rel="noreferrer">
                  {plain('shell.app.license')}
                </a>
              </div>
            </div>
            {!phone && (
              <nav className="topnav" aria-label={plain('shell.app.pages')}>
                <PageLinks page={page} />
              </nav>
            )}
          </div>
        </header>
        {phone && <PhoneBar page={page} column={column} onColumn={setColumn} />}
        {/* The Passwords page stays mounted behind the others, and loads there with no notice of its own. */}
        <Needs page="main" fallback={page === 'main' ? <Loading /> : null}>
          {(PasswordsPage) => <PasswordsPage column={column} onColumn={setColumn} active={page === 'main'} />}
        </Needs>
        {page === 'scoring' && (
          <Needs page="scoring" fallback={<Loading />}>
            {(ScoringPage) => <ScoringPage />}
          </Needs>
        )}
        {page === 'fun' && (
          <Needs page="fun" fallback={<Loading />}>
            {(FunPage) => <FunPage />}
          </Needs>
        )}
      </div>
    </ErrorBoundary>
  );
}

/**
 * A page while it loads: the animation index.html began with, still running
 * (components/loader.ts), and the words for it, for those who cannot see it.
 */
function Loading() {
  useLayoutEffect(holdLoader, []);
  return (
    <main aria-busy>
      <p className="sr-only" role="status">
        {plain('shell.app.loading')}
      </p>
    </main>
  );
}

interface BoundaryProps {
  children: ReactNode;
  /** What to do when the user asks to start over. Defaults to reloading the page; the app also forgets this tab's stored session, which a reload alone would bring back. */
  onReset?: () => void;
}

interface BoundaryState {
  error?: Error;
}

/**
 * Catches a render error anywhere below it and shows the message with a way
 * out, instead of leaving a blank page. Its words stay in the code, not the
 * catalogue: it is also the page for a catalogue that failed its check, and
 * for a bug in reading a message, when there is no message to read
 * (src/catalog/README.md, "What stays English").
 */
export class ErrorBoundary extends Component<BoundaryProps, BoundaryState> {
  override state: BoundaryState = {};

  static getDerivedStateFromError(error: Error): BoundaryState {
    return { error };
  }

  override componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Elegant Passwords hit an unexpected error', error, info.componentStack);
  }

  override render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    const reset = this.props.onReset ?? (() => window.location.reload());
    return (
      // A main landmark holding the alert: the page has nothing else to offer.
      <main className="app">
        <div role="alert">
          <h1>Something went wrong</h1>
          <p className="error">{error.message || String(error)}</p>
          <p className="hint">
            This is a bug in the app, not a problem with your settings. Nothing has been sent anywhere. Starting again forgets
            the passwords on screen and the sentences in this tab; My list and your settings stay.
          </p>
          <button type="button" className="primary" onClick={reset}>
            {this.props.onReset ? 'Forget this session and reload' : 'Reload the page'}
          </button>
        </div>
      </main>
    );
  }
}

/** The three page links: the desktop nav, and the phone menu behind the hamburger. */
function PageLinks({ page, onPick }: { page: Page; onPick?: () => void }) {
  return (
    <>
      {PAGES.map((pg) => (
        <a key={pg.id} href={pg.href} className={page === pg.id ? 'active' : ''} aria-current={page === pg.id ? 'page' : undefined} onClick={onPick}>
          {pageLabel(pg.id)}
        </a>
      ))}
    </>
  );
}

/**
 * On a phone a bar stuck to the top acts as the header: the page links fold
 * into a menu behind a hamburger at its left, and the three column tabs sit
 * centred, index tabs standing on its bottom edge. On the Scoring and Fun pages the page's name stands where the
 * tabs would be.
 */
function PhoneBar({ page, column, onColumn }: { page: Page; column: Column; onColumn: (next: Column) => void }) {
  const [open, setOpen] = useState(false);
  const menu = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e: PointerEvent) => {
      if (!menu.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation(); // closing the menu is all Escape does here (it would otherwise discard unapplied changes)
      if (menu.current?.contains(document.activeElement)) menu.current.querySelector('button')?.focus(); // focus never drops to the body
      setOpen(false);
    };
    const stops = [listen(document, 'pointerdown', onDown), listen(document, 'keydown', onKey, { capture: true })];
    return () => stops.forEach((stop) => stop());
  }, [open]);
  useEffect(() => {
    setOpen(false); // choosing a page closes the menu
  }, [page]);
  return (
    <div className="phone-bar">
      <div className="phone-menu" ref={menu}>
        <IconButton icon={<MenuIcon />} label={plain('shell.app.pages')} aria-expanded={open} aria-controls="phone-pages" onClick={() => setOpen(!open)} />
        {/* Always in the document, hidden while closed, so the button's aria-controls always has a target. */}
        <nav id="phone-pages" aria-label={plain('shell.app.pages')} hidden={!open}>
          <PageLinks page={page} onPick={() => setOpen(false)} />
        </nav>
      </div>
      {page === 'main' ? (
        <Tabs tabs={columnTabs()} value={column} onChange={onColumn} label={plain('shell.app.sections')} idPrefix="section" className="section-tabs" />
      ) : (
        <span className="phone-page">{pageLabel(page)}</span>
      )}
    </div>
  );
}
