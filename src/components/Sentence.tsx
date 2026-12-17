import { useEffect, useImperativeHandle, useLayoutEffect, useRef, type Ref } from 'react';
import { LENGTH_TAG_CHOICES, SHRINK_CHOICES } from '../lib/choices';
import { MIN_WORD, totalTagNumber, type LengthTag } from '../lib/fluff';
import { lengthTagSymbol, SHRINK_FROM_RANGE, TARGET_LENGTH_RANGE, type SentenceOptions } from '../lib/fromSentence';
import { comfortableSymbols, type Requirements } from '../lib/generate';
import { tagSymbols } from '../lib/swaps';
import { MAX_HINT_LENGTH } from '../lib/text';
import { Check, NumberField, Segmented } from './controls';
import { observeResize, onEnter, PLAIN_TEXT } from './hooks';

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
        <Segmented options={SHRINK_CHOICES} value={options.shrink} onPick={(shrink) => onOptionsChange({ ...options, shrink })} titles />
      </div>
      <p className="hint">{SHRINK_CHOICES.find((s) => s.value === options.shrink)?.hint}</p>
      <Check label="Small words become a capital letter (for → F, the → T)" checked={options.smallWordInitials} onChange={(smallWordInitials) => onOptionsChange({ ...options, smallWordInitials })} />
      <Check label="Short targets may drop words entirely (small words first)" checked={options.allowDropping} onChange={(allowDropping) => onOptionsChange({ ...options, allowDropping })} />
      <Check label="Pad a sentence that is under the minimum length" checked={options.padding} onChange={(padding) => onOptionsChange({ ...options, padding })} />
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
          The site allows none of {tagSymbols()[tag].map((c) => `“${c}”`).join(' ')}
          {comfortably.length ? ` (${comfortably.join(' and ')})` : ''}, so padding goes without a tag here.
        </p>
      )}
      <p className="hint">
        Padding only adds what is missing, after every word has been kept whole: a word when more than {MIN_WORD} short, a digit
        or symbol repeated (“$t33l” → “$t33333l”), a run of digits (123), closing marks (!!), and the tag last. The tag
        states the finished length, so it is worked out once, never by trial: 47 characters get “{tagSymbols().total[0]}{totalTagNumber(47)}”.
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
  useImperativeHandle(ref, () => own.current!, []);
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
      ref={own}
      id="sentence"
      className="sentence-text"
      data-testid="sentence"
      rows={1}
      {...PLAIN_TEXT}
      placeholder="Type a sentence of your own, or generate one"
      aria-describedby={describedBy}
      value={value}
      onChange={(e) => onChange(e.target.value.replace(/\s*\n\s*/g, ' '))}
      maxLength={MAX_HINT_LENGTH}
      onKeyDown={onEnter(() => onSubmit?.())}
    />
  );
}
