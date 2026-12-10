import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { usePageFirstWheel } from './components/columnScroll';
import { MEDIUM, NARROW, PHONE, useMediaQuery } from './components/useMediaQuery';
import { ApplyBar } from './components/ApplyBar';
import { SlowNotice } from './components/SlowNotice';
import { ErrorBoundary } from './components/ErrorBoundary';
import { RequirementsForm } from './components/RequirementsForm';
import { SelectedList } from './components/SelectedList';
import { SessionControls } from './components/SessionControls';
import { SiteRules } from './components/SiteRules';
import { CopyButton } from './components/CopyButton';
import { FittingOptions, SentenceField, SentenceStrength } from './components/Sentence';
import { StrengthPanel } from './components/StrengthPanel';
import { SuggestionCard, type CardContext } from './components/SuggestionCard';
import { DiceIcon, MenuIcon, RefreshIcon } from './components/icons';
import { panelId, Tabs, tabId } from './components/Tabs';
import { relevantTo, swapWords, TwistsPanel } from './components/TwistsPanel';
import { TypingMode } from './components/TypingMode';
import { TypingTest } from './components/TypingTest';
import { SORT_CHOICES } from './lib/choices';
import { presentSuggestions } from './lib/pipeline';
import { describeFix } from './lib/fitFixes';
import { capitalise, normalizeSentence } from './lib/text';
import { PasswordsProvider, usePasswords } from './state/PasswordsProvider';
import { SESSION_KEY } from './state/sessionStore';
import { browserStore, removeKey } from './state/storage';

/** The error page's way out: forget this tab's stored session (a bad record there would only crash again) and reload. */
const forgetAndReload = () => {
  removeKey(browserStore('session'), SESSION_KEY);
  window.location.reload();
};

// The Scoring and Fun pages carry their own text (the rubric tables, the rebuild prompts); they load when first visited.
const ScoringPage = lazy(() => import('./components/ScoringPage').then((m) => ({ default: m.ScoringPage })));
const FunPage = lazy(() => import('./components/FunPage').then((m) => ({ default: m.FunPage })));

type Page = 'main' | 'scoring' | 'fun';
const pageFromHash = (): Page => (window.location.hash === '#/fun' ? 'fun' : window.location.hash === '#/scoring' ? 'scoring' : 'main');
const PAGES: { id: Page; href: string; label: string }[] = [
  { id: 'main', href: '#/', label: 'Passwords' },
  { id: 'scoring', href: '#/scoring', label: 'Scoring' },
  { id: 'fun', href: '#/fun', label: 'Fun' },
];

const TITLE = '7he Eleg@nt Pa$$word!';
const LICENSE_URL = 'https://github.com/SalientForm/elegant-password/blob/main/LICENSE';
/** One line for the whole app, the same on every page. */
const DESCRIPTION = 'Passwords that read like a sentence, sit comfortably under your fingers, and are still hard to guess.';

type Column = 'options' | 'suggestions' | 'list';
/** The three columns in order, each with the label of the button it shrinks to when there is no room for all three. */
const COLUMNS: { id: Column; label: string }[] = [
  { id: 'options', label: 'Options' },
  { id: 'suggestions', label: 'Suggestions' },
  { id: 'list', label: 'Testing' },
];
/** A column's element id: the panel the matching tab in the phone bar controls. */
const columnId = (id: Column) => panelId('section', id);

export function App() {
  const [page, setPage] = useState<Page>(pageFromHash);
  const [column, setColumn] = useState<Column>('suggestions');
  const phone = useMediaQuery(PHONE);
  useEffect(() => {
    const onHash = () => setPage(pageFromHash());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  return (
    <ErrorBoundary onReset={forgetAndReload}>
      <div className="app">
        {/* The header: the title area and the three primary tabs (on a phone the tabs fold into the bar below, which sticks on its own). */}
        <header className="app-header">
          <div className="header-inner">
            <div className="topbar">
              <div className="topbar-text">
                <h1>{TITLE}</h1>
                <p className="tagline">{DESCRIPTION}</p>
              </div>
              <div className="credits">
                <span className="brand">
                  brought to you by <strong>SalientForm</strong>
                </span>
                <a className="license" href={LICENSE_URL} target="_blank" rel="noreferrer">
                  MIT License
                </a>
              </div>
            </div>
            {!phone && (
              <nav className="topnav" aria-label="Pages">
                <PageLinks page={page} />
              </nav>
            )}
          </div>
        </header>
        {phone && <PhoneBar page={page} column={column} onColumn={setColumn} />}
        <PasswordsProvider>
          {/* Kept mounted so settings, the sentence and the typing test survive a visit to the other pages. */}
          <div hidden={page !== 'main'}>
            <ElegantPasswords column={column} onColumn={setColumn} active={page === 'main'} />
          </div>
        </PasswordsProvider>
        <Suspense fallback={<p className="hint">Loading…</p>}>
          {page === 'scoring' && <ScoringPage />}
          {page === 'fun' && <FunPage />}
        </Suspense>
        <SlowNotice />
      </div>
    </ErrorBoundary>
  );
}

/** The three page links: the desktop nav, and the phone menu behind the hamburger. */
function PageLinks({ page, onPick }: { page: Page; onPick?: () => void }) {
  return (
    <>
      {PAGES.map((pg) => (
        <a key={pg.id} href={pg.href} className={page === pg.id ? 'active' : ''} aria-current={page === pg.id ? 'page' : undefined} onClick={onPick}>
          {pg.label}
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
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey, { capture: true });
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey, { capture: true });
    };
  }, [open]);
  useEffect(() => {
    setOpen(false); // choosing a page closes the menu
  }, [page]);
  return (
    <div className="phone-bar">
      <div className="phone-menu" ref={menu}>
        <button type="button" className="icon-button ghost" aria-label="Pages" aria-expanded={open} aria-controls="phone-pages" title="Pages" onClick={() => setOpen(!open)}>
          <MenuIcon />
        </button>
        {/* Always in the document, hidden while closed, so the button's aria-controls always has a target. */}
        <nav id="phone-pages" aria-label="Pages" hidden={!open}>
          <PageLinks page={page} onPick={() => setOpen(false)} />
        </nav>
      </div>
      {page === 'main' ? (
        <Tabs tabs={COLUMNS} value={column} onChange={onColumn} label="Sections" idPrefix="section" className="section-tabs" />
      ) : (
        <span className="phone-page">{PAGES.find((pg) => pg.id === page)!.label}</span>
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
  const shrunk = (id: Column) => !isOpen(id);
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
    opened.current = id;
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
  const columnProps = (id: Column) => ({
    id: columnId(id),
    tabIndex: -1,
    hidden: shrunk(id),
    ...(phone ? { role: 'tabpanel', 'aria-labelledby': tabId('section', id) } : {}),
  });
  const index = (id: Column) => COLUMNS.findIndex((c) => c.id === id);
  const firstOpen = COLUMNS.find((c) => isOpen(c.id))!.id;
  // A strip left of the open columns reads bottom to top, one right of them top to bottom (like a book spine either side).
  const strip = (id: Column) => (
    <div className={index(id) < index(firstOpen) ? 'strip left' : 'strip right'}>
      <button type="button" className="strip-button" aria-expanded={false} aria-controls={columnId(id)} onClick={() => open(id)}>
        {COLUMNS[index(id)]!.label}
      </button>
    </div>
  );
  // Kept until the batch or the target changes, so the cards' memo holds.
  const targetBits = applied.req.targetBits;
  const context = useMemo<CardContext | undefined>(
    () => (outcome?.ok ? { separator: outcome.separator, source: outcome.source, targetBits } : undefined),
    [outcome, targetBits],
  );
  const sentenceField = useRef<HTMLTextAreaElement>(null);
  const custom = p.sentenceSource === 'own';
  // Difficulty is for the chosen typing mode, so "Difficulty" order follows it too.
  const typingMode = p.typingMode;
  const ordered = useMemo(() => (outcome?.ok ? presentSuggestions(outcome.suggestions, typingMode, p.sort) : []), [outcome, typingMode, p.sort]);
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
            <p>Your settings could not be saved: this browser’s storage is full or blocked. They apply until this tab closes.</p>
            <button type="button" onClick={p.retrySaving}>
              Try again
            </button>
          </div>
        )}
        {/* The Presets card: the typing mode, then the site's rules (one tap, or pasted); each fills in the options below. */}
        <section className="panel presets-card" aria-labelledby="presets-heading">
          <h2 id="presets-heading">Presets</h2>
          <TypingMode />
          <SiteRules value={draft.req} onChange={p.setReq} />
        </section>
        <RequirementsForm value={draft.req} onChange={p.setReq} typingMode={draft.typingMode} />
        <FittingOptions options={draft.sentenceOptions} onOptionsChange={p.setSentenceOptions} req={draft.req} />
        <TwistsPanel req={draft.req} onReqChange={p.setReq} settings={draft.mappingSettings} onSettingsChange={p.setMappingSettings} relevant={relevant} typingMode={draft.typingMode} />
    </>
  );
  const centre = (
    <>
      {/* The sentence card: one box, generated into or typed in, labelled by where its sentence comes from. */}
      <section className="panel sentence-card" aria-labelledby="source-text">
        <h2 id="source-text">Source text</h2>
        <div className="sentence">
          <div className="sentence-label">
            <label className="field-label" htmlFor="sentence">
              Sentence
            </label>
            {p.sentenceSource && (
              <span id="sentence-source" className={`badge sentence-source ${p.sentenceSource}`} data-testid="sentence-source">
                {custom ? 'Custom' : 'Generated'}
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
            <CopyButton text={p.sentence} fallback={sentenceField} label="Copy sentence" icon />
            <button
              type="button"
              className="icon-button"
              onClick={p.newSentence}
              disabled={blocked}
              aria-label="Generate sentence"
              title={
                blocked
                  ? 'Fix the problems in the options first'
                  : `Generate a new sentence${custom ? ', replacing yours' : ''}${p.dirty ? ' (submits your changes too)' : ''}`
              }
            >
              <DiceIcon />
            </button>
          </div>
          <details className="more">
            <summary>About this sentence</summary>
            <p className="hint">
              Every suggestion below is built from the sentence in this box, and every sentence is fitted to the rules the
              same way, with the options under “Fitting the sentence”. The die generates one at random from the word lists,
              sized to the rules, and it is labelled Generated: the bits panel counts the draw exactly, for an attacker who
              knows this tool. It stays until you generate another, submit the box empty, or apply a new typing mode;
              changing the rules or refreshing the suggestions keeps it, fitted to the new rules.
            </p>
            <p className="hint">
              Type your own sentence, or edit the generated one, and submit it (Enter submits): it is then labelled Custom. A
              custom sentence is no longer a random draw, so its bits are counted from the text, an estimate. Edit it back to
              the generated words and it is Generated again.
              The sentence stays in this tab until you close it and is never sent anywhere; it is only kept longer if you add
              a password to your list, as that password’s hint.
            </p>
          </details>
        </div>
      </section>

      {/* The suggestions card: the heading, the order and Refresh row, messages, and a card per password. */}
      <section className="panel suggestions">
        <h2>Suggestions</h2>
        <div className="results-tools">
          <span className="field-label" id="order-by">
            Order by
          </span>
          <div className="segmented sort" role="group" aria-labelledby="order-by">
            {SORT_CHOICES.map((s) => (
              <button type="button" key={s.value} className={p.sort === s.value ? 'active' : ''} aria-pressed={p.sort === s.value} title={s.hint} onClick={() => p.setSort(s.value)}>
                {s.label}
              </button>
            ))}
          </div>
          <div className="actions">
            {p.busy && (
              <span className="working" role="status">
                Working…
              </span>
            )}
            <button
              type="button"
              className="icon-button primary"
              onClick={p.regenerate}
              disabled={blocked}
              aria-label="Refresh"
              title={
                blocked
                  ? 'Fix the problems in the options first'
                  : `New versions of the same sentence${p.dirty ? ' (submits your changes too)' : ''}`
              }
            >
              <RefreshIcon />
            </button>
          </div>
        </div>

        {outcome && !outcome.ok && (
          <div className="error" role="alert">
            <p>{outcome.unexpected ? `Unexpected error: ${outcome.error}` : outcome.error}</p>
            {p.fixes.length > 0 && (
              <>
                <p>Any one of these makes passwords:</p>
                <ul className="fixes">
                  {p.fixes.map((f) => (
                    <li key={`${f.kind}.${f.key}`}>{capitalise(describeFix(f))}.</li>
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
  const aside = (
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
  return (
    <main ref={columns} className={medium ? `columns medium outer-${outer}` : narrow ? `columns narrow${phone ? ' phone' : ''} focus-${column}` : 'columns'}>
      {strips && shrunk('options') && strip('options')}
      <div className="sidebar" {...columnProps('options')}>
        {options}
      </div>
      {strips && shrunk('suggestions') && strip('suggestions')}
      <div className="results" aria-busy={p.busy} {...columnProps('suggestions')}>
        {centre}
      </div>
      {strips && shrunk('list') && strip('list')}
      <div className="aside" {...columnProps('list')}>
        {aside}
      </div>
      <ApplyBar onShowProblems={showProblems} active={active} />
    </main>
  );
}
