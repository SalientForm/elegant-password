import { useEffect, useLayoutEffect, useRef, type Ref } from 'react';
import { LENGTH_TAG_CHOICES, SHRINK_CHOICES } from '../lib/choices';
import { MIN_WORD, totalTagNumber, type LengthTag } from '../lib/fluff';
import { lengthTagSymbol, SHRINK_FROM_RANGE, TAG_SYMBOLS, TARGET_LENGTH_RANGE, type SentenceOptions } from '../lib/fromSentence';
import { comfortableSymbols, type Requirements, type Suggestion } from '../lib/generate';
import { MAX_HINT_LENGTH } from '../lib/text';
import { NumberField } from './NumberField';
import { observeResize } from './resize';

interface FittingProps {
  options: SentenceOptions;
  onOptionsChange: (next: SentenceOptions) => void;
  /** The rules in the draft, to say when the chosen length tag cannot be used under them. */
  req?: Requirements;
}

/**
 * The Options column's card for fitting the sentence to the rules, generated
 * or the user's own: how long words shrink, small words become capitals or
 * drop, how short it is compressed, and how a short one is padded.
 */
export function FittingOptions({ options, onOptionsChange, req }: FittingProps) {
  // The tag needs one of its symbols; without one the padding still reaches the minimum, just untagged, and this says so.
  const tag = options.lengthTag;
  const noTag = req && options.padding && tag !== 'none' && !lengthTagSymbol(tag, comfortableSymbols(req));
  const comfortably = req ? [req.avoidPinkyStretch ? 'without a pinky stretch' : '', req.shiftReach ? 'with Shift within reach' : ''].filter(Boolean) : [];
  return (
    <section className="panel fitting" aria-labelledby="fitting-heading">
      <h2 id="fitting-heading">Fitting the sentence</h2>
      <p className="hint">
        How the sentence in the box, generated or your own, is typed to fit the rules. Every suggestion is fitted the same
        way.
      </p>
      <div className="shrink">
        <label className="field-label" htmlFor="shrink-from">
          Shrink words of
        </label>
        <NumberField
          id="shrink-from"
          value={options.shrinkFrom}
          min={SHRINK_FROM_RANGE.min}
          max={SHRINK_FROM_RANGE.max}
          onCommit={(n) => n !== null && onOptionsChange({ ...options, shrinkFrom: n })}
        />
        <span className="field-label">+ letters</span>
        <div className="segmented">
          {SHRINK_CHOICES.map((s) => (
            <button
              type="button"
              key={s.value}
              className={options.shrink === s.value ? 'active' : ''}
              aria-pressed={options.shrink === s.value}
              onClick={() => onOptionsChange({ ...options, shrink: s.value })}
              title={s.hint}
            >
              {s.label}
            </button>
          ))}
        </div>
      </div>
      <p className="hint">{SHRINK_CHOICES.find((s) => s.value === options.shrink)?.hint}</p>
      <label className="check">
        <input
          type="checkbox"
          checked={options.smallWordInitials}
          onChange={(e) => onOptionsChange({ ...options, smallWordInitials: e.target.checked })}
        />
        Small words become a capital letter (for → F, the → T)
      </label>
      <label className="check">
        <input
          type="checkbox"
          checked={options.allowDropping}
          onChange={(e) => onOptionsChange({ ...options, allowDropping: e.target.checked })}
        />
        Short targets may drop words entirely (small words first)
      </label>
      <label className="check">
        <input type="checkbox" checked={options.padding} onChange={(e) => onOptionsChange({ ...options, padding: e.target.checked })} />
        Pad a sentence that is under the minimum length
      </label>
      <label className="field">
        <span>Length tag at the end of the padding</span>
        <select value={options.lengthTag} disabled={!options.padding} onChange={(e) => onOptionsChange({ ...options, lengthTag: e.target.value as LengthTag })}>
          {LENGTH_TAG_CHOICES.map((t) => (
            <option key={t.value} value={t.value}>
              {t.label}
            </option>
          ))}
        </select>
      </label>
      {noTag && (
        <p className="hint">
          The site allows none of {TAG_SYMBOLS[tag].map((c) => `“${c}”`).join(' ')}
          {comfortably.length ? ` (${comfortably.join(' and ')})` : ''}, so padding goes without a tag here.
        </p>
      )}
      <p className="hint">
        Padding only adds what is missing, after every word has been kept whole: a word when more than {MIN_WORD} short, a digit
        or symbol repeated (“$t33l” → “$t33333l”), a run of digits (123), closing marks (!!), and the tag last. The tag
        states the finished length, so it is worked out once, never by trial: 47 characters get “{TAG_SYMBOLS.total[0]}{totalTagNumber(47)}”.
      </p>
      <label className="field inline">
        <span>Compress toward (characters)</span>
        <NumberField
          value={options.targetLength}
          min={TARGET_LENGTH_RANGE.min}
          max={TARGET_LENGTH_RANGE.max}
          allowEmpty
          placeholder="max"
          onCommit={(n) => onOptionsChange({ ...options, targetLength: n })}
        />
      </label>
      <p className="hint">
        The sentence is changed to fit the requirements above. Digits and symbols come from swaps where possible.
        To reach the length, the longest words lose vowels, then inner consonants (jupiter → jptr → jpr → jr), then small
        words drop, then words become initials, and finally words drop. A symbol between words is optional: pick “None”
        under Style. Random initials and swaps add strength. Nothing happens until you submit the change.
      </p>
    </section>
  );
}

interface SentenceFieldProps {
  /** The sentence box's text as it stands in the draft: the generated sentence, or the user's own. */
  value: string;
  onChange: (next: string) => void;
  /** Called on Enter: submit the edit at once. A sentence is one line, so Enter never adds a break. */
  onSubmit?: () => void;
  /** The id of what describes the sentence (its Generated or Custom label). */
  describedBy?: string;
  ref?: Ref<HTMLTextAreaElement>;
}

/** The one sentence box, generated into or typed in: a box that wraps like the text it holds and grows to fit it. */
export function SentenceField({ value, onChange, onSubmit, describedBy, ref }: SentenceFieldProps) {
  const own = useRef<HTMLTextAreaElement>(null);
  const fit = () => {
    const el = own.current;
    if (!el) return;
    el.style.height = 'auto';
    if (el.scrollHeight) el.style.height = `${el.scrollHeight + el.offsetHeight - el.clientHeight}px`; // no layout (as in tests): leave it to the rows
  };
  useLayoutEffect(fit, [value]);
  // A narrower column wraps the sentence onto more lines. Refitted in the next frame, not inside the observer's callback, so the new height is not a resize it has to report again in the same frame.
  useEffect(() => {
    const el = own.current;
    if (!el) return undefined;
    let width = el.clientWidth;
    let frame = 0;
    const stop = observeResize(el, () => {
      if (el.clientWidth === width) return;
      width = el.clientWidth;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(fit);
    });
    return () => {
      stop();
      cancelAnimationFrame(frame);
    };
  }, []);
  return (
    <textarea
      ref={(el) => {
        own.current = el;
        if (typeof ref === 'function') ref(el);
        else if (ref) ref.current = el;
      }}
      id="sentence"
      className="sentence-text"
      data-testid="sentence"
      rows={1}
      spellCheck={false}
      autoComplete="off"
      autoCorrect="off"
      autoCapitalize="off"
      placeholder="Type a sentence of your own, or generate one"
      aria-describedby={describedBy}
      value={value}
      onChange={(e) => onChange(e.target.value.replace(/\s*\n\s*/g, ' '))}
      maxLength={MAX_HINT_LENGTH}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && !e.nativeEvent.isComposing) { // Enter that accepts an IME candidate is the composition's, not a submit
          e.preventDefault();
          e.stopPropagation();
          onSubmit?.();
        }
      }}
    />
  );
}

export function SentenceStrength({ suggestions, sentence, drawn = false }: { suggestions: Suggestion[]; sentence: string; drawn?: boolean }) {
  const bits = suggestions.map((s) => s.bits);
  const lo = Math.min(...bits);
  const hi = Math.max(...bits);
  return (
    <section className="panel strength">
      <h2>{drawn ? 'Bits for this sentence' : 'Bits for your sentence'}</h2>
      <p className="sentence-text sentence-in-question" data-testid="sentence-in-question">
        {sentence}
      </p>
      <p>
        Counted from each password and {drawn ? 'its' : 'your'} sentence, for an attacker who knows this tool: a word on this tool's
        lists counts as one pick from that list, any other word as English-like text, a capital initial as one letter,
        a number as its digits, and the swaps as the number of ways they could have landed over the swaps in force.
        That gives {lo === hi ? lo.toFixed(1) : `${lo.toFixed(1)}–${hi.toFixed(1)}`} bits here, this session's figure;
        the Strength and Raw badges assume an attacker who does not know the tool.
      </p>
      {drawn ? (
        <p className="hint">
          The tool drew this sentence under earlier rules, and these rules would not draw its shape, so there is no plan
          to count it against: the passwords are fitted to the rules all the same. Generate a new sentence for one these
          rules draw.
        </p>
      ) : (
        <p className="hint">
          It is an estimate of the text, not of how guessable your sentence is to someone who knows you. A private, slightly
          odd sentence of five or more words is good. Quotes, lyrics, proverbs and anything about you (names, pets, teams)
          are weak, because attackers try them first, along with the usual swaps like <code>a → @</code>.
        </p>
      )}
    </section>
  );
}
