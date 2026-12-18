import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { sortChoices } from '../lib/choices';
import { describeFix } from '../lib/fitFixes';
import { plain } from '../lib/messages';
import { presentSuggestions } from '../lib/pipeline';
import { asSentence, capitalise, normalizeSentence } from '../lib/text';
import { PasswordsProvider, usePasswords } from '../state/PasswordsProvider';
import { ApplyBar, SlowNotice } from './ApplyBar';
import { columnId, columnTabs, type Column } from './columns';
import { usePageFirstWheel } from './columnScroll';
import { CopyButton, IconButton, Segmented, tabId } from './controls';
import { MEDIUM, NARROW, PHONE, useMediaQuery } from './hooks';
import { DiceIcon, RefreshIcon } from './icons';
import { RequirementsForm } from './RequirementsForm';
import { SelectedList, SessionControls } from './SelectedList';
import { FittingOptions, SentenceField } from './Sentence';
import { SiteRules, TypingMode } from './SiteRules';
import { SentenceStrength, StrengthPanel } from './StrengthPanel';
import { SuggestionCard, type CardContext } from './SuggestionCard';
import { relevantTo, swapWords, TwistsPanel } from './TwistsPanel';
import { TypingTest } from './TypingTest';

/**
 * The Passwords page with the state it owns. The app keeps it mounted behind
 * the other pages, hidden, so settings, the sentence and the typing test
 * survive a visit to them; the notice of slow work shows on every page.
 */
export function PasswordsPage({ active = true, ...columns }: ColumnsProps) {
  return (
    <>
      <PasswordsProvider>
        <div hidden={!active}>
          <ElegantPasswords {...columns} active={active} />
        </div>
      </PasswordsProvider>
      <SlowNotice />
    </>
  );
}

interface ColumnsProps {
  /** The column that is open where there is no room for all three. */
  column: Column;
  onColumn: (next: Column) => void;
  /** Whether the Passwords page is showing; behind Scoring and Fun it stays mounted but takes no keys. Defaults to true. */
  active?: boolean;
}

function ElegantPasswords({ column, onColumn, active = true }: ColumnsProps) {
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
  const tabs = columnTabs();
  const firstOpen = tabs.findIndex((c) => isOpen(c.id));
  return (
    // Each page is a main landmark of its own. This one stays mounted behind Scoring and Fun, hidden, so the page
    // showing is the document's one main that is not.
    <main ref={columns} hidden={!active} className={medium ? `columns medium outer-${outer}` : narrow ? `columns narrow${phone ? ' phone' : ''} focus-${column}` : 'columns'}>
      {tabs.map(({ id, label, className }, i) => (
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
