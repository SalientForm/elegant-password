import { useEffect, useImperativeHandle, useLayoutEffect, useRef, type Ref } from 'react';
import { lengthTagChoices, shrinkChoices } from '../lib/choices';
import { MIN_WORD, totalTagNumber, type LengthTag } from '../lib/fluff';
import { lengthTagSymbol, type SentenceOptions } from '../lib/fromSentence';
import { comfortableSymbols, type Requirements } from '../lib/generate';
import { tagSymbols } from '../lib/swaps';

import { Check, NumberField, Segmented } from './controls';
import { observeResize, onEnter, PLAIN_TEXT } from './hooks';
import { limits } from '../lib/catalog';
import { plain } from '../lib/messages';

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
  const comfortably = req ? [req.avoidPinkyStretch ? plain('web.fitting.withoutPinkyStretch') : '', req.shiftReach ? plain('web.fitting.shiftWithinReach') : ''].filter(Boolean) : [];
  return (
    <section className="panel fitting" aria-labelledby="fitting-heading">
      <h2 id="fitting-heading">{plain('web.fitting.heading')}</h2>
      <p className="hint">{plain('web.fitting.intro')}</p>
      <div className="shrink">
        <label className="field-label" htmlFor="shrink-from">
          {plain('web.fitting.shrinkFrom')}
        </label>
        <NumberField
          id="shrink-from"
          value={options.shrinkFrom}
          min={limits().shrinkFrom.min}
          max={limits().shrinkFrom.max}
          onCommit={(n) => n !== null && onOptionsChange({ ...options, shrinkFrom: n })}
        />
        <span className="field-label">{plain('web.fitting.letters')}</span>
        <Segmented options={shrinkChoices()} value={options.shrink} onPick={(shrink) => onOptionsChange({ ...options, shrink })} titles />
      </div>
      <p className="hint">{shrinkChoices().find((s) => s.value === options.shrink)?.hint}</p>
      <Check label={plain('web.fitting.smallWordInitials')} checked={options.smallWordInitials} onChange={(smallWordInitials) => onOptionsChange({ ...options, smallWordInitials })} />
      <Check label={plain('web.fitting.allowDropping')} checked={options.allowDropping} onChange={(allowDropping) => onOptionsChange({ ...options, allowDropping })} />
      <Check label={plain('web.fitting.padding')} checked={options.padding} onChange={(padding) => onOptionsChange({ ...options, padding })} />
      <label className="field">
        <span>{plain('web.fitting.lengthTag')}</span>
        <select value={options.lengthTag} disabled={!options.padding} onChange={(e) => onOptionsChange({ ...options, lengthTag: e.target.value as LengthTag })}>
          {lengthTagChoices().map((t) => (
            <option key={t.value} value={t.value}>
              {t.label}
            </option>
          ))}
        </select>
      </label>
      {noTag && (
        <p className="hint">
          {plain(comfortably.length ? 'web.fitting.noTagComfortably' : 'web.fitting.noTag', {
            symbols: tagSymbols()[tag].map((symbol) => plain('web.fitting.symbol', { symbol })).join(' '),
            comfortably,
          })}
        </p>
      )}
      <p className="hint">{plain('web.fitting.paddingHint', { minWord: MIN_WORD, length: 47, tag: `${tagSymbols().total[0]}${totalTagNumber(47)}` })}</p>
      <label className="field inline">
        <span>{plain('web.fitting.targetLength')}</span>
        <NumberField
          value={options.targetLength}
          min={limits().targetLength.min}
          max={limits().targetLength.max}
          allowEmpty
          placeholder={plain('web.fitting.noTarget')}
          onCommit={(n) => onOptionsChange({ ...options, targetLength: n })}
        />
      </label>
      <p className="hint">{plain('web.fitting.howHint')}</p>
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
      placeholder={plain('web.sentence.placeholder')}
      aria-describedby={describedBy}
      value={value}
      onChange={(e) => onChange(e.target.value.replace(/\s*\n\s*/g, ' '))}
      maxLength={limits().maxHintLength}
      onKeyDown={onEnter(() => onSubmit?.())}
    />
  );
}
