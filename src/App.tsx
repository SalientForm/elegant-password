import { Component, Fragment, lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type ErrorInfo, type ReactNode } from 'react';
import { ApplyBar, SlowNotice } from './components/ApplyBar';
import { usePageFirstWheel } from './components/columnScroll';
import { CopyButton, IconButton, panelId, Segmented, tabId, Tabs } from './components/controls';
import { listen, MEDIUM, NARROW, PHONE, useMediaQuery } from './components/hooks';
import { DiceIcon, MenuIcon, RefreshIcon } from './components/icons';
import { RequirementsForm } from './components/RequirementsForm';
import { SelectedList, SessionControls } from './components/SelectedList';
import { FittingOptions, SentenceField } from './components/Sentence';
import { SiteRules, TypingMode } from './components/SiteRules';
import { SentenceStrength, StrengthPanel } from './components/StrengthPanel';
import { SuggestionCard, type CardContext } from './components/SuggestionCard';
import { relevantTo, swapWords, TwistsPanel } from './components/TwistsPanel';
import { TypingTest } from './components/TypingTest';
import { Message } from './components/Message';
import { Needs } from './components/Needs';
import { loadDomains, type DomainName } from './lib/catalog';
import { sortChoices } from './lib/choices';
import { presentSuggestions } from './lib/pipeline';
import { describeFix } from './lib/fitFixes';
import { plain } from './lib/messages';
import { asSentence, capitalise, normalizeSentence } from './lib/text';
import { PasswordsProvider, usePasswords } from './state/PasswordsProvider';
import { clearSession } from './state/sessionStore';
import { browserStore } from './state/storage';

/** The error page's way out: forget this tab's stored session (a bad record there would only crash again) and reload. */
const forgetAndReload = () => {
  clearSession(browserStore('session'));
  window.location.reload();
};

type Page = 'main' | 'scoring' | 'fun';
export const pageFromHash = (): Page => (window.location.hash === '#/fun' ? 'fun' : window.location.hash === '#/scoring' ? 'scoring' : 'main');

/**
 * The catalogue's domains each page reads (src/lib/catalog.ts), loaded when it is first shown; the base and the web's
 * messages are there from the start (src/catalog/web.ts). The Passwords page scores every password against the
 * common passwords, reads a site's pasted rules and checks the stored settings as a configuration (whose problems are
 * a configuration's messages). It stays mounted behind the other pages, so its needs load on every first page. The
 * Scoring page states the common passwords' count and source; the Fun page's prompts state them, the rules-text
 * reader's figures, and tep's and a configuration's words. <Needs> (src/components/Needs.tsx) waits for them.
 */
export const PAGE_NEEDS: Readonly<Record<Page, readonly DomainName[]>> = {
  main: ['commonPasswords', 'ruleText', 'messages.config'],
  scoring: ['messages.scoringPage', 'commonPasswords'],
  fun: ['messages.prompts', 'messages.cli', 'messages.config', 'commonPasswords', 'ruleText'],
};

// The Scoring and Fun pages carry their own text (the rubric tables, the rebuild prompts); they load when first
// visited, their code and their domains at once, behind the Suspense below. <Needs> around each finds its domains
// loaded by then; it waits only for a catalogue installed since (a test's).
const ScoringPage = lazy(() => Promise.all([import('./components/ScoringPage'), loadDomains(PAGE_NEEDS.scoring)]).then(([m]) => ({ default: m.ScoringPage })));
const FunPage = lazy(() => Promise.all([import('./components/FunPage'), loadDomains(PAGE_NEEDS.fun)]).then(([m]) => ({ default: m.FunPage })));
/** The pages, each named by its message (web.page.<id>). */
const PAGES: { id: Page; href: string }[] = [
  { id: 'main', href: '#/' },
  { id: 'scoring', href: '#/scoring' },
  { id: 'fun', href: '#/fun' },
];
const pageLabel = (id: Page) => plain(`web.page.${id}`);

const LICENSE_URL = 'https://github.com/SalientForm/elegant-password/blob/main/LICENSE';

type Column = 'options' | 'suggestions' | 'list';
/** The three columns in order, each with its class; its label (web.column.<id>) is the button it shrinks to when there is no room for all three. */
const COLUMNS: { id: Column; className: string }[] = [
  { id: 'options', className: 'sidebar' },
  { id: 'suggestions', className: 'results' },
  { id: 'list', className: 'aside' },
];
/** The columns with their labels, as the phone bar's tabs and the strips name them. */
const columnTabs = () => COLUMNS.map((c) => ({ ...c, label: plain(`web.column.${c.id}`) }));
/** A column's element id: the panel the matching tab in the phone bar controls. */
const columnId = (id: Column) => panelId('section', id);

export function App() {
  const [page, setPage] = useState<Page>(pageFromHash);
  const [column, setColumn] = useState<Column>('suggestions');
  const phone = useMediaQuery(PHONE);
  useEffect(() => listen(window, 'hashchange', () => setPage(pageFromHash())), []);

  return (
    <ErrorBoundary onReset={forgetAndReload}>
      <div className="app">
        {/* The header: the title area and the three primary tabs (on a phone the tabs fold into the bar below, which sticks on its own). */}
        <header className="app-header">
          <div className="header-inner">
            <div className="topbar">
              <div className="topbar-text">
                <h1>{plain('web.app.title')}</h1>
                {/* One line for the whole app, the same on every page. */}
                <p className="tagline">{plain('web.app.description')}</p>
              </div>
              <div className="credits">
                <span className="brand">
                  <Message id="web.app.brand" />
                </span>
                <a className="license" href={LICENSE_URL} target="_blank" rel="noreferrer">
                  {plain('web.app.license')}
                </a>
              </div>
            </div>
            {!phone && (
              <nav className="topnav" aria-label={plain('web.app.pages')}>
                <PageLinks page={page} />
              </nav>
            )}
          </div>
        </header>
        {phone && <PhoneBar page={page} column={column} onColumn={setColumn} />}
        {/* Behind another page the Passwords page waits for its domains with no notice of its own. */}
        <Needs domains={PAGE_NEEDS.main} fallback={page === 'main' ? <Loading /> : null}>
          <PasswordsProvider>
            {/* Kept mounted so settings, the sentence and the typing test survive a visit to the other pages. */}
            <div hidden={page !== 'main'}>
              <ElegantPasswords column={column} onColumn={setColumn} active={page === 'main'} />
            </div>
          </PasswordsProvider>
        </Needs>
        <Suspense fallback={<Loading />}>
          {page === 'scoring' && (
            <Needs domains={PAGE_NEEDS.scoring} fallback={<Loading />}>
              <ScoringPage />
            </Needs>
          )}
          {page === 'fun' && (
            <Needs domains={PAGE_NEEDS.fun} fallback={<Loading />}>
              <FunPage />
            </Needs>
          )}
        </Suspense>
        <SlowNotice />
      </div>
    </ErrorBoundary>
  );
}

/** What a page shows while its code or its domains load. */
const Loading = () => (
  <main>
    <p className="hint">{plain('web.app.loading')}</p>
  </main>
);

/**
 * The app, or, when startup failed before it could render (the catalogue,
 * src/catalog, failed its check: src/main.tsx), the error page with the
 * problem, through the same boundary.
 */
export function Startup({ failed }: { failed?: Error }) {
  return failed ? <ErrorBoundary failed={failed}>{null}</ErrorBoundary> : <App />;
}

interface BoundaryProps {
  children: ReactNode;
  /** What to do when the user asks to start over. Defaults to reloading the page; the app also forgets this tab's stored session, which a reload alone would bring back. */
  onReset?: () => void;
  /** An error from before anything could render, shown at once. */
  failed?: Error;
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
  override state: BoundaryState = this.props.failed ? { error: this.props.failed } : {};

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
        <IconButton icon={<MenuIcon />} label={plain('web.app.pages')} aria-expanded={open} aria-controls="phone-pages" onClick={() => setOpen(!open)} />
        {/* Always in the document, hidden while closed, so the button's aria-controls always has a target. */}
        <nav id="phone-pages" aria-label={plain('web.app.pages')} hidden={!open}>
          <PageLinks page={page} onPick={() => setOpen(false)} />
        </nav>
      </div>
      {page === 'main' ? (
        <Tabs tabs={columnTabs()} value={column} onChange={onColumn} label={plain('web.app.sections')} idPrefix="section" className="section-tabs" />
      ) : (
        <span className="phone-page">{pageLabel(page)}</span>
      )}
    </div>
  );
}

interface ColumnsProps {
  /** The column that is open where there is no room for all three. */
  column: Column;
  onColumn: (next: Column) => void;
  /** Whether the Passwords page is showing; behind Scoring and Fun it stays mounted but takes no keys. Defaults to true. */
  active?: boolean;
}

export function ElegantPasswords({ column, onColumn, active = true }: ColumnsProps) {
  const p = usePasswords();
  const { outcome, draft, applied } = p;
  const fewer = useMediaQuery(MEDIUM); // fewer than three columns fit
  const narrow = useMediaQuery(NARROW); // only one
  const phone = useMediaQuery(PHONE);
  const medium = fewer && !narrow; // two: Suggestions and one outer column
  // In the medium range Options starts open and Testing shrunk, whenever the page loads or the width enters the range; the choice is not kept.
  const [outer, setOuter] = useState<Column>('options');
  useEffect(() => {
    if (medium) setOuter('options');
  }, [medium]);
  const isOpen = (id: Column) => (!fewer ? true : medium ? id === 'suggestions' || id === outer : id === column);
  // Desktop and the medium range: the header scrolls away first, then the open columns stick and scroll on their own.
  const columns = useRef<HTMLElement>(null);
  usePageFirstWheel(columns, !narrow);
  // A column opened from its button takes keyboard focus: the button it was on is gone.
  const opened = useRef<Column>(undefined);
  useEffect(() => {
    const id = opened.current;
    if (id === undefined || !isOpen(id)) return;
    opened.current = undefined;
    columns.current?.querySelector<HTMLElement>(`#${columnId(id)}`)?.focus({ preventScroll: true });
  });
  const open = (id: Column) => {
    // Only a column that was shut: for one already open nothing is drawn again now, and the focus would move to it on
    // some later render, out of the field the user had started typing in.
    if (!isOpen(id)) opened.current = id;
    if (medium) setOuter(id);
    else onColumn(id);
  };
  // From the floating bar: open the options and put focus on the field the first problem is shown beside.
  const showProblems = () => {
    open('options');
    const field = p.problems[0]?.fields[0];
    requestAnimationFrame(() => {
      const form = columns.current?.querySelector(`#${columnId('options')}`);
      (form?.querySelector<HTMLElement>(`[data-field="${field}"]`) ?? form?.querySelector<HTMLElement>('[aria-invalid="true"]'))?.focus();
    });
  };
  const blocked = p.problems.length > 0;
  /** The tooltip of a button that submits the draft on its way: what stops it, or what it does. */
  const submits = (does: string) => (blocked ? plain('web.submit.blocked') : p.dirty ? plain('web.submit.withChanges', { does }) : does);
  // Practise from a card: the typing test takes the password, and on a narrow screen its column opens.
  const practiseLatest = useRef<(s: { password: string; hint: string }) => void>(() => {});
  practiseLatest.current = (s) => {
    p.practise(s);
    if (!isOpen('list')) open('list');
  };
  // Stable, so the cards' memo holds; it reads the current column layout through the ref, written on each render.
  const practiseHere = useCallback((s: { password: string; hint: string }) => practiseLatest.current(s), []);
  /** A shrunken column is a button in a strip, except on a phone, where the tabs in the bar stand in. */
  const strips = fewer && !phone;
  // Kept until the batch or the target changes, so the cards' memo holds.
  const targetBits = applied.req.targetBits;
  const context = useMemo<CardContext | undefined>(
    () => (outcome?.ok ? { source: outcome.source, targetBits } : undefined),
    [outcome, targetBits],
  );
  const sentenceField = useRef<HTMLTextAreaElement>(null);
  const custom = p.sentenceSource === 'own';
  // Difficulty is for the chosen typing mode, so "Difficulty" order follows it too.
  const ordered = useMemo(() => (outcome?.ok ? presentSuggestions(outcome.suggestions, p.typingMode, p.sort) : []), [outcome, p.typingMode, p.sort]);
  // Swaps whose letters are in no word of the sentence in the box, drawn or custom, cannot apply: show them disabled.
  // The batch's sentence as fitted is exact when the batch was made from this box with the same made-up nouns asked
  // for; otherwise the box's own words serve (swapWords). Kept until those words change, so the swaps panel's memo holds.
  const madeFrom = outcome?.ok ? (outcome.source === 'own' ? (applied.editedSentence ?? '') : (outcome.generated?.words.join(' ') ?? '')) : '';
  const fitted = outcome?.ok && outcome.typedWords && draft.req.madeUp === applied.req.madeUp && normalizeSentence(madeFrom).join(' ') === normalizeSentence(p.sentence).join(' ') ? outcome.typedWords : undefined;
  const swappable = swapWords(p.sentence, draft.req.madeUp, fitted)?.join(' ');
  const relevant = useMemo(() => (swappable ? relevantTo(swappable.split(' '), draft.req.easeSwaps) : undefined), [swappable, draft.req.easeSwaps]);
  // Keys follow the password so a card keeps its open "Why?" when the order changes; a repeated password gets a suffix.
  const seen = new Map<string, number>();
  const keys = ordered.map((s) => {
    const n = seen.get(s.password) ?? 0;
    seen.set(s.password, n + 1);
    return n ? `${s.password}#${n}` : s.password;
  });

  const options = (
    <>
        {p.notice && (
          <p className="warning" role="status">
            {p.notice}
          </p>
        )}
        {p.persistence.settings === 'failed' && (
          <div className="warning storage-failed" role="alert">
            <p>{plain('web.settings.saveFailed')}</p>
            <button type="button" onClick={p.retrySaving}>
              {plain('web.storage.tryAgain')}
            </button>
          </div>
        )}
        {/* The Presets card: the typing mode, then the site's rules (one tap, or pasted); each fills in the options below. */}
        <section className="panel presets-card" aria-labelledby="presets-heading">
          <h2 id="presets-heading">{plain('web.presets.heading')}</h2>
          <TypingMode />
          <SiteRules value={draft.req} onChange={p.setReq} />
        </section>
        <RequirementsForm value={draft.req} onChange={p.setReq} typingMode={draft.typingMode} />
        <FittingOptions options={draft.sentenceOptions} onOptionsChange={p.setSentenceOptions} req={draft.req} />
        <TwistsPanel req={draft.req} onReqChange={p.setReq} settings={draft.mappingSettings} onSettingsChange={p.setMappingSettings} relevant={relevant} typingMode={draft.typingMode} />
    </>
  );
  const suggestions = (
    <>
      {/* The sentence card: one box, generated into or typed in, labelled by where its sentence comes from. */}
      <section className="panel sentence-card" aria-labelledby="source-text">
        <h2 id="source-text">{plain('web.sentence.heading')}</h2>
        <div className="sentence">
          <div className="sentence-label">
            <label className="field-label" htmlFor="sentence">
              {plain('web.sentence.label')}
            </label>
            {p.sentenceSource && (
              <span id="sentence-source" className={`badge sentence-source ${p.sentenceSource}`} data-testid="sentence-source">
                {plain(custom ? 'web.sentence.custom' : 'web.sentence.generated')}
              </span>
            )}
          </div>
          <div className="sentence-row">
            <SentenceField
              value={p.sentence}
              onChange={p.setSentence}
              onSubmit={p.apply}
              describedBy={p.sentenceSource ? 'sentence-source' : undefined}
              ref={sentenceField}
            />
            <CopyButton text={p.sentence} fallback={sentenceField} label={plain('web.sentence.copy')} icon />
            <IconButton icon={<DiceIcon />} look="" label={plain('web.sentence.generate')} title={submits(plain(custom ? 'web.sentence.generateReplacing' : 'web.sentence.generateNew'))} disabled={blocked} onClick={p.newSentence} />
          </div>
          <details className="more">
            <summary>{plain('web.sentence.about')}</summary>
            <p className="hint">{plain('web.sentence.aboutDrawn')}</p>
            <p className="hint">{plain('web.sentence.aboutOwn')}</p>
          </details>
        </div>
      </section>

      {/* The suggestions card: the heading, the order and Refresh row, messages, and a card per password. */}
      <section className="panel suggestions">
        <h2>{plain('web.suggestions.heading')}</h2>
        <div className="results-tools">
          <span className="field-label" id="order-by">
            {plain('web.suggestions.orderBy')}
          </span>
          <Segmented className="segmented sort" labelledBy="order-by" options={sortChoices()} value={p.sort} onPick={p.setSort} titles />
          <div className="actions">
            {p.busy && (
              <span className="working" role="status">
                {plain('web.suggestions.working')}
              </span>
            )}
            <IconButton icon={<RefreshIcon />} look="primary" label={plain('web.suggestions.refresh')} title={submits(plain('web.suggestions.refreshTitle'))} disabled={blocked} onClick={p.regenerate} />
          </div>
        </div>

        {outcome && !outcome.ok && (
          <div className="error" role="alert">
            <p>{outcome.unexpected ? plain('web.suggestions.unexpected', { error: outcome.error }) : outcome.error}</p>
            {p.fixes.length > 0 && (
              <>
                <p>{plain('web.suggestions.fixes')}</p>
                <ul className="fixes">
                  {p.fixes.map((f) => (
                    <li key={`${f.kind}.${f.key}`}>{asSentence(capitalise(describeFix(f)))}</li>
                  ))}
                </ul>
              </>
            )}
          </div>
        )}

        {outcome?.ok && context && (
          <div className={p.stale ? 'batch stale' : 'batch'}>
            {outcome.warnings.map((w) => (
              <p className="warning" key={w}>
                {w}
              </p>
            ))}
            {ordered.map((s, i) => (
              <SuggestionCard
                key={keys[i]}
                suggestion={s}
                context={context}
                index={i}
                selected={p.isSelected(s.password)}
                onAdd={p.addSelected}
                onPractise={practiseHere}
              />
            ))}
          </div>
        )}
      </section>

      {/* The strength panel stays a card of its own. */}
      {outcome?.ok && context && (
        <div className={p.stale ? 'batch stale' : 'batch'}>
          {outcome.plan ? (
            <StrengthPanel plan={outcome.plan} target={applied.req.targetBits} />
          ) : (
            <SentenceStrength suggestions={outcome.suggestions} sentence={outcome.suggestions[0]?.hint ?? applied.editedSentence ?? ''} drawn={outcome.source === 'drawn'} />
          )}
        </div>
      )}
    </>
  );
  const list = (
    <>
      <TypingTest />
      <SelectedList />
      <SessionControls />
    </>
  );

  // Fewer than three columns fit: in the medium range Suggestions and one
  // outer column stay open and the third shrinks to a button; narrower still,
  // one column stays open in normal flow and the other two shrink. A shrunken
  // column is a button in a thin sticky strip, in column order, centred so it
  // is always in reach. On a phone the open column takes the whole width and
  // the bar's tabs choose it. Shrunken columns stay mounted, hidden, so
  // nothing in them is lost.
  const firstOpen = COLUMNS.findIndex((c) => isOpen(c.id));
  return (
    // Each page is a main landmark of its own. This one stays mounted behind Scoring and Fun, hidden, so the page
    // showing is the document's one main that is not.
    <main ref={columns} hidden={!active} className={medium ? `columns medium outer-${outer}` : narrow ? `columns narrow${phone ? ' phone' : ''} focus-${column}` : 'columns'}>
      {columnTabs().map(({ id, label, className }, i) => (
        <Fragment key={id}>
          {/* A strip left of the open columns reads bottom to top, one right of them top to bottom (like a book spine either side). */}
          {strips && !isOpen(id) && (
            <div className={i < firstOpen ? 'strip left' : 'strip right'}>
              <button type="button" className="strip-button" aria-expanded={false} aria-controls={columnId(id)} onClick={() => open(id)}>
                {label}
              </button>
            </div>
          )}
          <div
            className={className}
            id={columnId(id)}
            tabIndex={-1}
            hidden={!isOpen(id)}
            aria-busy={id === 'suggestions' ? p.busy : undefined}
            {...(phone ? { role: 'tabpanel', 'aria-labelledby': tabId('section', id) } : {})}
          >
            {{ options, suggestions, list }[id]}
          </div>
        </Fragment>
      ))}
      <ApplyBar onShowProblems={showProblems} active={active} />
    </main>
  );
}
