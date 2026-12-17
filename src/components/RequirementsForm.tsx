import { Fragment, memo, useEffect, useReducer, useRef, type ReactNode } from 'react';
import { defaultTypingMode, type TypingMode } from '../lib/difficulty';
import { comfortChoices, isSymbolSeparator, separatorKinds, separatorChoices, separatorNote } from '../lib/choices';
import { mustContain, separatorExample, strengthPresets, type Requirements } from '../lib/generate';
import { madeUpNouns, pools } from '../lib/grammar';
import { catalog, derived, limits } from '../lib/catalog';
import { farShiftLetters, farShiftSymbols, pinkyStretchSymbols } from '../lib/keyboard';
import { minimalBits, modeLabel, optionValueText, profileLabels, profileValues, unusedIn, type ProfileKey } from '../lib/modeProfiles';
import { ignoredSymbols, ruleProblems, type RuleProblem } from '../lib/validation';
import { Check, countOptions, NumberField, Segmented, titled } from './controls';
import { listen } from './hooks';

/** How long typing in a number field must pause before a new problem shows. */
export const SETTLE_MS = 700;

/**
 * The rule problems to show. A number field commits every valid prefix as it
 * is typed, so "16" passes through "1" and would flash "minimum above
 * maximum"; while a number is being typed, new problems wait for a pause or
 * for the field to lose focus. Problems that are fixed go at once. This only
 * delays what is shown: submitting still refuses any draft with problems.
 *
 * Typing is noted in a ref, not state: a re-render between the browser
 * changing a controlled input and React's change handler reading it would
 * put the old value back ("10" typed over "5" became "510").
 */
export function useShownProblems(live: RuleProblem[]): RuleProblem[] {
  const typing = useRef(false);
  const held = useRef(live);
  const timer = useRef<number | undefined>(undefined);
  const [, rerender] = useReducer((n: number) => n + 1, 0);

  useEffect(() => {
    const isNumber = (t: EventTarget | null) => t instanceof HTMLInputElement && t.type === 'number';
    const settle = () => {
      window.clearTimeout(timer.current);
      if (!typing.current) return;
      typing.current = false;
      rerender();
    };
    const onInput = (e: Event) => {
      if (!isNumber(e.target)) return;
      typing.current = true; // read by the render the field's own change handler causes
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(settle, SETTLE_MS);
    };
    const onFocusOut = (e: Event) => {
      if (isNumber(e.target)) settle();
    };
    // Capture, so typing is noted before the field's own change handler commits the value.
    const stops = [listen(document, 'input', onInput, { capture: true }), listen(document, 'focusout', onFocusOut, { capture: true })];
    return () => {
      stops.forEach((stop) => stop());
      window.clearTimeout(timer.current);
    };
  }, []);

  if (!typing.current) {
    held.current = live;
    return live;
  }
  const still = new Set(live.map((p) => p.message));
  return held.current.filter((p) => still.has(p.message));
}

interface ModeChangedProps {
  /** The option this warning sits beside. */
  option: ProfileKey;
  req: Requirements;
  typingMode: TypingMode;
  onChange: (next: Requirements) => void;
}

/**
 * Beside an option whose value differs from the typing mode's own: the
 * mode's value ("Ten-finger sets this to Moderate") and a button that puts
 * it back. Nothing while they agree. The mode stays picked, marked as
 * changed (TypingMode, in SiteRules.tsx); Difficulty is still scored for it.
 */
export function ModeChanged({ option, req, typingMode, onChange }: ModeChangedProps) {
  const own = profileValues(typingMode, req)[option];
  if (req[option] === own) return null;
  const mode = modeLabel(typingMode);
  return (
    <p className="mode-changed">
      <span>
        {mode} sets this to {optionValueText(option, own)}.
      </span>
      <button type="button" className="ghost" aria-label={`Put back ${profileLabels()[option]} to ${mode}'s`} onClick={() => onChange({ ...req, [option]: own })}>
        Put back
      </button>
    </p>
  );
}

interface Props {
  value: Requirements;
  onChange: (next: Requirements) => void;
  /** The draft's typing mode: options that have no meaning in it are disabled, with the reason. */
  typingMode?: TypingMode;
}

/** Where in the form a problem shows: beside the first field it names, under these fields' part of the form; any other field's above them all. */
const anchors = () => ({
  length: ['minLength', 'maxLength'],
  must: mustContain().map((c) => c.key),
  allows: ['allowedSymbols', 'allowSpaces'],
  strength: ['targetBits'],
  separator: ['separator'],
  style: ['initials', 'shorthand', 'madeUp', 'count'],
}) satisfies Record<string, (keyof Requirements)[]>;
type Anchor = keyof ReturnType<typeof anchors> | 'other';
const anchorOf = (p: RuleProblem): Anchor => {
  const all = anchors();
  return (Object.keys(all) as (keyof typeof all)[]).find((a) => (all[a] as (keyof Requirements)[]).includes(p.fields[0]!)) ?? 'other';
};

/** The strength preset that is just the site's rules. */
const minimalLabel = () => strengthPresets().find((p) => p.bits === minimalBits())!.label;
const strengthOptions = () => derived('requirementsForm.strengths', () => strengthPresets().map((p) => ({ value: p.bits, hint: p.hint, label: titled(p.label, `${p.bits} bits`) })));

type ComfortOption = 'avoidPinkyStretch' | 'shiftReach' | 'easeSwaps';

/** The comfort options a typing mode may have no use for, each with what it does: its keys are the installed layout's. */
const comfortOptions = (): { key: ComfortOption; hint: ReactNode }[] => [
  {
    key: 'avoidPinkyStretch',
    hint: (
      <>
        Skips symbols more than one key from where your pinkies rest (<code>{pinkyStretchSymbols().join(' ')}</code>) in twists
        and closing marks.
      </>
    ),
  },
  {
    key: 'shiftReach',
    hint: (
      <>
        For one hand holding Shift: skips symbols more than {catalog().layout.layout.oneHandShiftReach} keys from both Shift keys
        (<code>{farShiftSymbols().join(' ')}</code>) in twists and closing marks, and puts the capital on a word that does not start
        with <code>{farShiftLetters().join(' ')}</code> when the sentence has one.
      </>
    ),
  },
  {
    key: 'easeSwaps',
    hint: 'A word with a same-finger jump or a long reach gets one fixed misspelling that removes it: “wise” → wyse, “cool” → cul. Comfort then ranks words as typed. A fixed rule that comes with the word, so it adds no strength and nothing to remember, and the hint keeps the word as written.',
  },
];

/** How many words take each shape, each with what the shape is. A made-up noun is worth one pick from every made-up noun. */
const shapes = (): { key: 'initials' | 'shorthand' | 'madeUp'; max: number; hint: () => string }[] => [
  { key: 'initials', max: limits().maxInitials, hint: () => 'Words typed as one capital letter: “brings” → B. Shorter, but each counts for less.' },
  { key: 'shorthand', max: limits().maxShorthand, hint: () => 'First letter and last consonant: “gently” → gy, “jupiter” → jr.' },
  { key: 'madeUp', max: limits().maxMadeUp, hint: () => `Nouns made of up to two key rolls, all lowercase or ALL CAPS: “ert” + “dfg” → ertdfg. Fast, and each is worth about ${Math.round(Math.log2(madeUpNouns().length))} bits.` },
];

export const RequirementsForm = memo(function RequirementsForm({ value, onChange, typingMode = defaultTypingMode() }: Props) {
  const set = <K extends keyof Requirements>(key: K, v: Requirements[K]) => onChange({ ...value, [key]: v });
  /** Beside an option that differs from the typing mode's own: the mode's value and a button that puts it back. */
  const changed = (option: ProfileKey) => <ModeChanged option={option} req={value} typingMode={typingMode} onChange={onChange} />;
  // Every contradiction shows beside the first field it names, and every field it names is marked and points at it.
  const problems = useShownProblems(ruleProblems(value));
  const mark = (field: keyof Requirements) => {
    const p = problems.find((x) => x.fields.includes(field));
    return p ? { 'aria-invalid': true as const, 'aria-describedby': `problems-${anchorOf(p)}`, 'data-field': field } : {};
  };
  const problemsAt = (anchor: Anchor) => {
    const here = problems.filter((p) => anchorOf(p) === anchor);
    return here.length > 0 && (
      <div id={`problems-${anchor}`} className="field-errors">
        {here.map((p) => (
          <p className="field-error" key={p.message}>
            {p.message}
          </p>
        ))}
      </div>
    );
  };
  const number = (label: string, key: 'minLength' | 'maxLength' | 'targetBits' | 'count', min: number, max: number, className = 'field') => (
    <label className={className}>
      <span>{label}</span>
      <NumberField value={value[key]} min={min} max={max} onCommit={(n) => n !== null && set(key, n)} {...mark(key)} />
    </label>
  );
  const tick = (key: 'allowSpaces' | 'shortest' | 'glue' | ComfortOption, label: ReactNode, disabled = false) => <Check label={label} checked={value[key]} disabled={disabled} onChange={(on) => set(key, on)} />;

  const symbolSeparator = isSymbolSeparator(value.separator);
  const note = separatorNote(value);
  const ignored = ignoredSymbols(value.allowedSymbols);
  // Whether these rules rule out a space as the separator: the core's separator check, the one the error below comes from.
  const spaceRuledOut = !!separatorChoices(value).find((c) => c.value === ' ')?.problem;
  // What the number is worth: one pick from the number pool at this comfort (where it goes adds a little more).
  const numberBits = Math.round(Math.log2(pools(value.comfort).num.length));

  return (
    <form className="panel form" onSubmit={(e) => e.preventDefault()}>
      <h2>Requirement options</h2>
      {problemsAt('other')}

      <fieldset>
        <legend>Length</legend>
        <div className="row">
          {number('Minimum', 'minLength', limits().minLength, limits().maxLength)}
          {number('Maximum', 'maxLength', limits().minLength, limits().maxLength)}
        </div>
        {problemsAt('length')}
      </fieldset>

      <fieldset>
        <legend>Must contain</legend>
        {mustContain().map(({ key, label, max }) => (
          <div className="must" key={key}>
            <Check label={label} checked={value[key] > 0} onChange={(on) => set(key, on ? 1 : 0)} />
            <label className="at-least">
              <span>at least</span>
              <NumberField
                min={1}
                max={max}
                disabled={value[key] === 0}
                aria-label={`Minimum ${label.toLowerCase()}`}
                value={value[key] > 0 ? value[key] : null}
                onCommit={(n) => n !== null && set(key, n)}
                {...mark(key)}
              />
            </label>
          </div>
        ))}
        {problemsAt('must')}
      </fieldset>

      <fieldset>
        <legend>Site allows</legend>
        {tick('allowSpaces', 'Spaces')}
        <label className="field">
          <span>Symbols</span>
          <input
            type="text"
            spellCheck={false}
            className="mono"
            value={value.allowedSymbols}
            onChange={(e) => set('allowedSymbols', e.target.value)}
            {...mark('allowedSymbols')}
          />
        </label>
        {problemsAt('allows')}
        {ignored.length > 0 && (
          <p className="hint">
            Not used: {ignored.map((c) => (c === ' ' ? 'space' : `"${c}"`)).join(' ')}. Only keyboard symbols count here; letters
            and digits are always allowed{ignored.includes(' ') ? ', and spaces go by the Spaces box' : ''}.
          </p>
        )}
      </fieldset>

      <fieldset>
        <legend>Strength</legend>
        <Segmented className="presets" buttonClass="preset" options={strengthOptions()} value={value.targetBits} onPick={(bits) => set('targetBits', bits)} titles />
        {number(`${profileLabels().targetBits} in bits`, 'targetBits', 0, limits().maxTargetBits, 'field inline')}
        {changed('targetBits')}
        {tick('shortest', profileLabels().shortest)}
        {changed('shortest')}
        <p className="hint">
          Draws the shortest sentence that still reaches the target, then types any sentence, drawn or your own, as
          short as it can while it still does, so the password is as short as the target allows. At {minimalLabel()} it is
          the shortest password the site's rules allow.
        </p>
        {problemsAt('strength')}
      </fieldset>

      <fieldset>
        <legend>{profileLabels().comfort}</legend>
        <Segmented options={comfortChoices()} value={value.comfort} onPick={(comfort) => set('comfort', comfort)} />
        <p className="hint">{comfortChoices().find((c) => c.value === value.comfort)?.hint}</p>
        {changed('comfort')}
        {comfortOptions().map(({ key, hint }) => {
          // Why the option has no meaning in the typing mode, when it has none: its box is disabled and the hint says why.
          const unused = unusedIn(typingMode).find((u) => u.key === key)?.reason;
          return (
            <Fragment key={key}>
              {tick(key, profileLabels()[key], !!unused)}
              <p className="hint">{unused ?? hint}</p>
              {changed(key)}
            </Fragment>
          );
        })}
      </fieldset>

      <fieldset>
        <legend>Style</legend>
        <span className="field-label" id="separator-label">
          Separator between words
        </span>
        <div className="separator-row">
          {/* A space the site forbids cannot be picked; one picked before spaces were ruled out stays, with the error below. */}
          <Segmented
            options={separatorKinds()}
            value={value.separator}
            onPick={(separator) => set('separator', separator)}
            labelledBy="separator-label"
            titles
            buttonProps={(c, chosen) => ({ ...(c.value === ' ' && spaceRuledOut ? { disabled: !chosen, title: 'The site does not allow spaces' } : {}), ...(chosen ? mark('separator') : {}) })}
          />
          <input
            type="text"
            className={symbolSeparator ? 'mono separator-symbol active' : 'mono separator-symbol'}
            maxLength={1}
            spellCheck={false}
            autoComplete="off"
            placeholder={`or ${separatorExample()}`}
            aria-label="Separator symbol"
            value={symbolSeparator ? value.separator : ''}
            onChange={(e) => {
              const typed = [...e.target.value].slice(-1).join('');
              set('separator', typed === '' ? 'auto' : typed); // emptied: back to Automatic
            }}
            {...(symbolSeparator ? mark('separator') : {})}
          />
        </div>
        {problemsAt('separator')}
        {!problems.some((p) => p.fields[0] === 'separator') && (
          <p className="hint">
            {note.kind === 'symbol' ? `${note.text} Clear the box for Auto.` : note.text}
            {spaceRuledOut && value.separator !== ' ' ? ' Space is not available: the site does not allow spaces.' : ''}
          </p>
        )}
        {changed('separator')}
        <Check
          label={`${profileLabels().includeNumber}: placed at random in a drawn sentence (about ${numberBits} bits for two keystrokes, plus its place), put in front of your own`}
          checked={value.includeNumber || value.minDigits > 0}
          disabled={value.minDigits > 0}
          onChange={(on) => set('includeNumber', on)}
        />
        {value.minDigits > 0 && <p className="hint">Always on while digits are required under Must contain.</p>}
        {changed('includeNumber')}
        {shapes().map(({ key, max, hint }) => (
          <Fragment key={key}>
            <span className="field-label">{profileLabels()[key]}</span>
            <Segmented className="segmented four" options={countOptions(max)} value={value[key]} onPick={(n) => set(key, n)} />
            <p className="hint">{hint()}</p>
            {changed(key)}
          </Fragment>
        ))}
        {tick('glue', 'Glue numbers and small words to the next word (5ls, Fp33z)')}
        {changed('glue')}
        {number('Suggestions', 'count', limits().minCount, limits().maxCount, 'field inline')}
        {problemsAt('style')}
      </fieldset>
    </form>
  );
});
