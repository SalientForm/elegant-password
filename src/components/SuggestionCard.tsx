import { memo, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { criterionOf, LEVELS, typingModeLabel, type Difficulty, type TypingMode } from '../lib/difficulty';
import { describeRemoved } from '../lib/ease';
import type { SentenceKind } from '../lib/engine';
import { capitalInitials, changedWordsOf, easedOf, twistKind, twistOptionsLine, typingLines } from '../lib/explain';
import { roleLabel, type Suggestion } from '../lib/generate';
import { KEYBOARD_ROWS, lookupKey } from '../lib/keyboard';
import { passwordScores } from '../lib/passwordScores';
import { difficultyBand, largeNumber, READING_ORDER, scoreReadings } from '../lib/readings';
import { MEMORABILITY, scoreCold } from '../lib/score';
import { ZXCVBN_BAND, ZXCVBN_GUESSES_PER_SECOND, ZXCVBN_LEVELS, ZXCVBN_VERSION, zxcvbnLine } from '../lib/zxcvbnReading';
import type { SelectedEntry } from '../state/selectedStore';
import { useZxcvbn, type ZxcvbnState } from '../state/zxcvbnCheck';
import { CheckIcon, ChevronUpIcon, CopyButton, InfoIcon, InstantTip, KeyboardIcon, observeResize, PlusIcon, StackTable, TipGroup, TOUCH, TrashIcon, useMediaQuery } from './controls';

interface BadgeProps {
  /** Strength: for an attacker who knows English and the usual habits, not this tool. */
  strength: number;
  /** Raw: brute force over the characters used. */
  raw: number;
  difficulty: Pick<Difficulty, 'score' | 'level' | 'label' | 'mode'>;
  /** Undefined when there is no hint to compare with (a password typed in by hand). */
  memorability?: number;
  /** What the zxcvbn library says; undefined leaves its badge out. */
  zxcvbn?: ZxcvbnState;
  /** This session's bits, shown last on a card; undefined leaves the figure out. */
  bits?: number;
  /** The strength target; the bits figure is marked when below it. */
  target?: number;
}

/** One badge of the row: what it shows, and its full reading, which is its tip and its name to a screen reader. */
interface Badge {
  className: string;
  shown: React.ReactNode;
  text: string;
  /** False for a placeholder, which has nothing more to say than it shows. */
  tip?: false;
}

/** The fourth badge: zxcvbn's word for the password, "zxcvbn strong", or a placeholder while it is worked out. */
function zxcvbnBadge(state: ZxcvbnState): Badge {
  if (state === 'pending') return { className: 'badge zxcvbn pending', shown: 'zxcvbn…', text: 'zxcvbn: checking…', tip: false };
  if (state === 'failed') return { className: 'badge zxcvbn pending', shown: 'zxcvbn n/a', text: 'zxcvbn: not available (the library did not load)', tip: false };
  return {
    className: `badge zxcvbn band-${ZXCVBN_BAND[state.label]}`,
    shown: <>zxcvbn {state.label}</>,
    text: `${zxcvbnLine(state)}: a second opinion from the zxcvbn library (${ZXCVBN_VERSION}), its crack time for an offline attack on a slow hash, ${largeNumber(ZXCVBN_GUESSES_PER_SECOND)} guesses a second (${state.label}: ${ZXCVBN_LEVELS[state.label]}). Worked out here in this browser; not one of this app's scores`,
  };
}

/** This session's figure for an attacker who knows the tool and the swaps in force; shown dim beside the badges, marked when below the strength target, and never saved. */
function bitsFigure(bits: number, target?: number): Badge {
  const below = target !== undefined && bits < target;
  return {
    className: below ? 'bits below' : 'bits',
    shown: <>{bits.toFixed(1)} bits if the tool is known{below ? `, below the ${target}-bit target` : ''}</>,
    text: `${bits.toFixed(1)} bits for an attacker who knows this tool and this session's swaps: the words drawn, the separator when Auto draws one, and where the swaps landed. This session only; not saved with the password. Unlike the plan's figure, it counts this one password, not every length the rules allow${below ? `. Below the ${target}-bit target` : ''}`,
  };
}

/**
 * The score badges, "Strength 63", "Raw 184", "Difficulty 44", zxcvbn's
 * word ("zxcvbn strong") fourth when given, and "Memorability 71", with
 * the full reading in each tooltip (src/lib/readings.ts), then the bits
 * figure when given. The row is one tab stop; the arrow keys move along it.
 */
export function ScoreBadges({ strength, raw, difficulty, memorability, zxcvbn, bits, target }: BadgeProps) {
  const r = scoreReadings({ strength, raw, difficulty, memorability });
  // Every badge's colour is its reading's band (src/lib/readings.ts); Raw has none.
  const badges: Badge[] = READING_ORDER.map((key) => ({ className: `badge ${key} band-${r[key].band ?? 'none'}`, shown: <>{r[key].label} {r[key].value}</>, text: r[key].text }));
  if (zxcvbn) badges.splice(READING_ORDER.indexOf('memorability'), 0, zxcvbnBadge(zxcvbn));
  if (bits !== undefined) badges.push(bitsFigure(bits, target));
  // Each badge opens the app's instant tip with its full reading; no browser tooltip. The badge is an image to a screen reader: its name is the whole reading.
  return (
    <TipGroup label="Scores">
      {badges.map(({ className, shown, text, tip }, i) => {
        const badge = (
          <span key={i} className={className} role="img" aria-label={text}>
            {shown}
          </span>
        );
        return tip === false ? (
          badge
        ) : (
          <InstantTip key={i} content={text} className="badge-tip">
            {badge}
          </InstantTip>
        );
      })}
    </TipGroup>
  );
}

interface PasswordTextProps {
  password: string;
  className?: string;
  /** The element, for a Copy button's selection fallback. */
  ref?: React.Ref<HTMLElement>;
}

/**
 * A password on screen. Cut short by its column, it ends in an ellipsis and
 * becomes a button: a click or tap (Enter or Space from the keyboard) shows
 * the whole of it, wrapped onto as many lines as it needs, and the same
 * click folds it back. One that fits is plain text. Nothing here copies:
 * that is the Copy button's job on a touch screen, and the selection's on a
 * desktop.
 */
export function PasswordText({ password, className = 'password', ref }: PasswordTextProps) {
  const el = useRef<HTMLElement>(null);
  useImperativeHandle(ref, () => el.current!);
  const [cut, setCut] = useState(false);
  const [revealed, setRevealed] = useState(false);
  // A new password starts folded.
  useEffect(() => setRevealed(false), [password]);
  // Whether the column cuts it, measured again whenever it is resized; while it is shown whole there is nothing to measure.
  useLayoutEffect(() => {
    const node = el.current;
    if (!node || revealed) return undefined;
    const measure = () => setCut(node.scrollWidth > node.clientWidth + 1);
    measure();
    return observeResize(node, measure);
  }, [password, revealed]);
  const toggle = () => setRevealed((r) => !r);
  const button = cut || revealed;
  return (
    <code
      ref={el}
      className={`${className}${revealed ? ' revealed' : ''}${button ? ' can-reveal' : ''}`}
      {...(button
        ? {
            role: 'button',
            tabIndex: 0,
            'aria-expanded': revealed,
            title: revealed ? 'Show less' : 'Show the whole password',
            onClick: toggle,
            onKeyDown: (e: React.KeyboardEvent<HTMLElement>) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                e.stopPropagation();
                toggle();
              }
            },
          }
        : {})}
    >
      {password}
    </code>
  );
}

/** QWERTY board with the keys a password uses lit up, brighter for repeats. */
function KeyboardMap({ text }: { text: string }) {
  const uses = new Map<string, number>();
  let shift = 0;
  let space = 0;
  for (const c of text) {
    const k = lookupKey(c);
    if (!k) continue;
    if (k.shifted) shift++;
    if (k.key.base === ' ') space++;
    else uses.set(k.key.base, (uses.get(k.key.base) ?? 0) + 1);
  }
  const max = Math.max(1, ...uses.values());
  const heat = (n = 0) => (n ? ({ '--heat': String(0.3 + (0.7 * n) / max) } as React.CSSProperties) : undefined);
  const cls = (n: number, extra = '') => `key${extra}${n ? ' used' : ''}${n / max > 0.4 ? ' hot' : ''}`;

  return (
    <div className="keyboard" aria-hidden>
      {KEYBOARD_ROWS.map((row, y) => (
        <div className="krow" key={y} style={{ paddingLeft: `${row.offset * 1.9}em` }}>
          {row.keys.map((k) => (
            <span key={k} className={cls(uses.get(k) ?? 0)} style={heat(uses.get(k))}>
              {k}
            </span>
          ))}
        </div>
      ))}
      <div className="krow">
        <span className={cls(shift, ' wide')} style={heat(shift)}>
          shift
        </span>
        <span className={cls(space, ' space')} style={heat(space)}>
          space
        </span>
      </div>
    </div>
  );
}

/** One password scored against each rubric criterion. */
function DifficultyTable({ difficulty }: { difficulty: Difficulty }) {
  const rows = difficulty.criteria.map(({ id, value, level, points }) => {
    const criterion = criterionOf(id, difficulty.mode);
    const pip = <span className={`pip band-${difficultyBand(level)}`}>{LEVELS[level]}</span>;
    return { title: criterion.measures, cells: [criterion.name, criterion.format(value), pip, <>{points % 1 ? points.toFixed(1) : points} / {criterion.weight}</>] };
  });
  return <StackTable head={['Criterion', 'Measured', 'Level', 'Points']} rows={rows} />;
}

export interface CardContext {
  /** The strength target the batch was made for: a card below it is marked. */
  targetBits: number;
  /** 'own' when built from the user's own sentence. */
  source: SentenceKind;
}

interface CardProps {
  suggestion: Suggestion;
  context: CardContext;
  index: number;
  /** Whether this password is already in the user's list. */
  selected?: boolean;
  onAdd?: (s: Suggestion) => unknown;
  /** Make this password the one under test in the typing test, without adding it. */
  onPractise?: (s: Suggestion) => void;
}

/** The width of an element's content as laid out, whatever its own box is stretched or clipped to. */
function contentWidth(el: HTMLElement): number {
  const range = document.createRange();
  range.selectNodeContents(el);
  return typeof range.getBoundingClientRect === 'function' ? range.getBoundingClientRect().width : 0;
}

/**
 * Whether a card's password at its full width and its buttons cannot share
 * the first row; undefined while the card has no layout (its column is
 * hidden), when the last answer should stand. Both widths come from content,
 * never from boxes the stacked layout itself stretches or centres, so the
 * answer never depends on the state it decides.
 */
export function needsStack(head: HTMLElement): boolean | undefined {
  const row = head.querySelector<HTMLElement>('.card-row');
  const password = head.querySelector<HTMLElement>('.password');
  const buttons = head.querySelector<HTMLElement>('.card-buttons');
  if (!row || !password || !buttons || row.clientWidth === 0) return undefined;
  const gap = parseFloat(getComputedStyle(row).columnGap) || 0;
  return contentWidth(password) + contentWidth(buttons) + gap > row.clientWidth + 1;
}

// The card renders only when its own props change; the page keeps those props stable, so a keystroke or a busy flip elsewhere passes it by.
export const SuggestionCard = memo(function SuggestionCard({ suggestion, context, index, selected = false, onAdd, onPractise }: CardProps) {
  const mine = context.source === 'own';
  const touch = useMediaQuery(TOUCH); // a Copy button only where selecting text is hard
  const [open, setOpen] = useState(false); // every "Why?" starts closed
  const code = useRef<HTMLElement>(null);
  const head = useRef<HTMLDivElement>(null);
  const { password, hint, words, checks, twists, difficulty } = suggestion;
  // Too narrow for the password and its buttons on one row: the password, the badges and the buttons each take a row, centred.
  const [stacked, setStacked] = useState(false);
  useLayoutEffect(() => {
    const el = head.current;
    if (!el) return undefined;
    const measure = () => {
      const next = needsStack(el);
      if (next !== undefined) setStacked(next);
    };
    measure();
    return observeResize(el, measure); // one observer serves every card; a hidden column's cards measure again once shown
  }, [password]);
  const whyId = `why-${index}`;
  const zxcvbn = useZxcvbn(password);
  // The memorability breakdown comes from the same cold score as the badge.
  const cold = useMemo(() => scoreCold(password, hint), [password, hint]);
  const memo = cold.memorability;
  // A deliberately swapped word is whole as typed ("cool" as "cul"), so only shortened and dropped words count as changed.
  const changedWords = changedWordsOf(cold.words);
  // Deliberate swaps are read from the password and hint, like everything else the card says.
  const eased = easedOf(cold.words);
  const initials = capitalInitials(words);

  return (
    <article className="card" aria-label={`Suggestion ${index + 1}`}>
      <div className={stacked ? 'card-head stacked' : 'card-head'} ref={head}>
        <div className="card-row">
          <PasswordText password={password} ref={code} />
          <div className="actions card-buttons">
            <button type="button" className="icon-button ghost" onClick={() => setOpen(!open)} aria-expanded={open} aria-controls={whyId} aria-label={open ? 'Hide why' : 'Why?'} title={open ? 'Hide why' : 'Why?'}>
              {open ? <ChevronUpIcon /> : <InfoIcon />}
            </button>
            {touch && <CopyButton text={password} fallback={code} icon />}
            {onPractise && (
              <button type="button" className="icon-button ghost" onClick={() => onPractise(suggestion)} aria-label="Practise" title="Practise typing it in the typing test">
                <KeyboardIcon />
              </button>
            )}
            {onAdd && (
              <button
                type="button"
                className="icon-button"
                onClick={() => onAdd(suggestion)}
                disabled={selected}
                aria-pressed={selected}
                aria-label={selected ? 'Added' : 'Add'}
                title={selected ? 'Already in my list' : 'Add to my list'}
              >
                {selected ? <CheckIcon /> : <PlusIcon />}
              </button>
            )}
          </div>
        </div>
        <div className="card-row">
          <div className="actions">
            <ScoreBadges strength={suggestion.strength} raw={suggestion.raw} difficulty={difficulty} zxcvbn={zxcvbn} memorability={suggestion.memorability} bits={suggestion.bits} target={context.targetBits} />
          </div>
        </div>
      </div>

      {open && (
        <div className="why" id={whyId}>
          <section>
            <h3>Easy to remember</h3>
            <p className="hint-line">
              <span className="field-label">Hint:</span> {hint}
            </p>
            <div className="chips">
              {words.map((w, i) => {
                const changed = w.text !== w.original;
                // Your own words need no part-of-speech label; only show what they were when they changed.
                const role = w.slot === 'yours' ? '' : roleLabel(w);
                const label = changed ? (role ? `${role}: ${w.original}` : w.original) : role;
                return (
                  <span className={`chip ${w.slot}${initials.includes(w) ? ' initial' : changed ? ' twisted' : ''}`} key={i} title={changed ? `changed from "${w.original}"` : undefined}>
                    <span>{w.text}</span>
                    {label && <small>{label}</small>}
                  </span>
                );
              })}
            </div>
            {mine ? (
              <p>It is your own sentence, so you already know it. Remember how it was changed:</p>
            ) : (
              <p>
                It is a complete sentence, so you remember one picture instead of a string of characters. Imagine the
                scene once: who is doing what, to what
                {words.some((w) => w.slot === 'end' || w.slot === 'prep') ? ', and where or when' : ''}. Grammar keeps
                the words in order for you.
              </p>
            )}
            {/* Fitting draws the initials for every sentence, the user's own as well as the tool's. */}
            {initials.some((w) => w.original !== w.text) && (
              <p>
                Capital letters stand for whole words: picture{' '}
                {initials
                  .filter((w) => w.original !== w.text)
                  .map((w) => `“${w.original}” for ${w.text}`)
                  .join(', ')}
                . Any word with that letter works.
              </p>
            )}
            {suggestion.steps.length > 0 && (
              <ul className="twist-list">
                {suggestion.steps.map((step) => (
                  <li key={step}>{step}</li>
                ))}
              </ul>
            )}
            {eased.length > 0 && (
              <>
                <p>
                  Deliberate swaps make awkward words easier to type. They follow a fixed rule, so they add no
                  strength and nothing to remember: each comes with its word:
                </p>
                <ul className="twist-list eased-list">
                  {eased.map((e) => (
                    <li key={e.word}>
                      <code>{e.rule.from}</code> → <code>{e.rule.to}</code> in “{e.word}” ({e.text}) removes {describeRemoved(e)}
                      <small> (deliberate swap)</small>
                    </li>
                  ))}
                </ul>
              </>
            )}
            {twists.length > 0 && (
              <ul className="twist-list">
                {twists.map((t, i) => (
                  <li key={i}>
                    <code>{t.mapping.from}</code> → <code>{t.mapping.to || '–'}</code> in “{t.before}”
                    <small> ({twistKind(t)})</small>
                  </li>
                ))}
              </ul>
            )}
            {twistOptionsLine(suggestion) && <p>{twistOptionsLine(suggestion)}</p>}
          </section>

          <section>
            <h3>Fast to type</h3>
            <ul>
              {typingLines(suggestion).map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
            <KeyboardMap text={password} />
          </section>

          <section>
            <h3>
              Difficulty score: {difficulty.score} / 100 ({difficulty.label.toLowerCase()}), {typingModeLabel(difficulty.mode).toLowerCase()}
            </h3>
            <DifficultyTable difficulty={difficulty} />
          </section>

          <section>
            <h3>Memorability: {memo.score} / 100</h3>
            <p>
              How closely it still looks like its hint, and how short it is. Words that keep their full length count in
              full, shortened words count the fraction kept, dropped words nothing; shorter is better; a random swap
              costs a little, a deliberate swap nothing.
            </p>
            <ul>
              <li>
                {memo.sameSize} of {cold.words.length} hint words keep their full length
                {changedWords.length
                  ? `: ${changedWords
                      .map((w) => (w.form === 'dropped' ? `“${w.word}” was dropped` : `“${w.word}” became “${w.text}” (${[...w.text].length} of ${[...w.word].length} letters)`))
                      .join(', ')}`
                  : ''}
                . Fidelity {Math.round(memo.fidelity * 100)}%, worth {MEMORABILITY.fidelityWeight * 100}% of the score.
              </li>
              <li>
                {[...password].length} characters: brevity {Math.round(memo.brevity * 100)}% (full marks at {MEMORABILITY.shortAt} or fewer, none at{' '}
                {MEMORABILITY.longAt} or more), worth {MEMORABILITY.brevityWeight * 100}%.
              </li>
              <li>
                {memo.swappedWords === 0
                  ? 'No random swaps, so no penalty.'
                  : `${memo.swappedWords} word${memo.swappedWords === 1 ? ' has' : 's have'} random swaps: −${memo.swapPenalty} points.`}
                {eased.length > 0 && ` ${eased.length === 1 ? 'The deliberate swap costs' : `The ${eased.length} deliberate swaps cost`} nothing: ${eased.length === 1 ? 'it comes' : 'each comes'} with its word.`}
              </li>
            </ul>
          </section>

          <section>
            <h3>Meets the requirements</h3>
            <ul className="checks">
              {checks.map((c) => (
                <li key={c.rule} className={c.met ? 'met' : 'unmet'}>
                  <strong>{c.rule}</strong>: {c.how}
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}
    </article>
  );
});

interface EntryProps {
  entry: SelectedEntry;
  onRemove: (password: string) => void;
  typingMode: TypingMode;
  practise: (entry: SelectedEntry) => void;
  /** Whether its zxcvbn reading could not be worked out (the library did not load). */
  failed: boolean;
}

/**
 * One row of My list. It reads no context: it takes what it shows as props,
 * so a change elsewhere on the page does not render it. In a module other
 * than My list's, so the render-count tests can wrap the component it renders.
 */
export const ListEntry = memo(function ListEntry({ entry, onRemove, typingMode, practise, failed }: EntryProps) {
  const touch = useMediaQuery(TOUCH);
  const scores = useMemo(() => passwordScores(entry.password, entry.hint, typingMode), [entry.password, entry.hint, typingMode]);
  const code = useRef<HTMLElement>(null);
  return (
    <li className="entry">
      <div className="entry-main">
        <PasswordText password={entry.password} className="password entry-password" ref={code} />
        <p className="entry-hint">
          <span className="field-label">Hint:</span> {entry.hint || <em>none</em>}
        </p>
        {entry.zxcvbn && <p className="entry-hint zxcvbn-line">{zxcvbnLine(entry.zxcvbn)}</p>}
      </div>
      <div className="actions">
        <ScoreBadges
          {...scores}
          zxcvbn={entry.zxcvbn ?? (failed ? 'failed' : 'pending')}
        />
        {touch && <CopyButton text={entry.password} fallback={code} icon />}
        <button type="button" className="icon-button ghost" onClick={() => practise(entry)} aria-label={`Practise ${entry.password}`} title="Practise typing it in the typing test">
          <KeyboardIcon />
        </button>
        <button type="button" className="icon-button ghost" onClick={() => onRemove(entry.password)} aria-label={`Remove ${entry.password} from my list`} title="Remove from my list">
          <TrashIcon />
        </button>
      </div>
    </li>
  );
});
