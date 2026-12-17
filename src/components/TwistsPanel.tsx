import { memo, useState } from 'react';
import { mappingBlock, type Requirements, separatorsFor } from '../lib/generate';
import { easedText } from '../lib/ease';
import { isListWord } from '../lib/grammar';
import { normalizeSentence } from '../lib/text';
import { profileLabels } from '../lib/modeProfiles';
import { builtInMappings, builtInSets, customMappingProblem, DEFAULT_MAPPING_SETTINGS, kindLabel, type Mapping, mappingKey, mappingsOf, type MappingSettings } from '../lib/swaps';
import { defaultTypingMode, type TypingMode } from '../lib/difficulty';
import { attempt } from '../state/storage';
import { countOptions, Segmented } from './controls';
import { ModeChanged } from './RequirementsForm';
import { limits } from '../lib/catalog';
import { plain } from '../lib/messages';
import { Message } from './Message';

interface Props {
  req: Requirements;
  onReqChange: (next: Requirements) => void;
  settings: MappingSettings;
  onSettingsChange: (next: MappingSettings) => void;
  /**
   * Whether a mapping can apply at all to the sentence in the box (its
   * "replace" letters can come together in a word fitting types). Mappings
   * that cannot are shown disabled. Omit when the words are not known yet.
   */
  relevant?: (m: Pick<Mapping, 'from'>) => boolean;
  /** The draft's typing mode: the minimum swaps says so when it differs from the mode's own. */
  typingMode?: TypingMode;
}

/** Whether `from`'s letters are in `word` in that order, with or without letters between them. */
const inOrder = (from: string, word: string) => {
  let found = 0;
  for (const c of word) if (found < from.length && c === from[found]) found++;
  return found === from.length;
};

/**
 * Whether a mapping could land in any of these words as fitting types them.
 * Shrinking takes letters out of a word, which can bring a mapping's letters
 * together ("totems" typed "ttms" takes tt→t), so the letters need only be in
 * the word in order; a word eased for typing (`eased`: the rules have
 * deliberate swaps on) is typed in its own spelling ("tweak" as "tweek").
 */
export const relevantTo =
  (words: readonly string[], eased = false) =>
  (m: Pick<Mapping, 'from'>) =>
    words.some((w) => inOrder(m.from, w) || (eased && easedText(w).includes(m.from)));

/**
 * The words a swap could land in, for the sentence in the box, drawn or
 * custom; undefined when they cannot be known yet, so no swap is greyed.
 * Swaps match lowercase letters in the typed words, and every typed word
 * is a word of the batch's sentence after its made-up nouns, or what is
 * left of one (shrinking, initials and two-letter words only take letters
 * away, and padding comes after the swaps) or its eased spelling. So
 * `fitted`, that sentence from an outcome made from this box, is exact. Without it, the box's own words
 * serve, unless made-up nouns are still to be swapped in (one may bring
 * letters the sentence lacks).
 */
export function swapWords(box: string, madeUp: number, fitted: readonly string[] | undefined): readonly string[] | undefined {
  if (fitted) return fitted;
  const words = normalizeSentence(box);
  if (!words.length) return undefined;
  // Without the batch, the box's words have no roles, so a made-up noun already in it cannot be told from a word the
  // user typed that is spelled like one: while any are asked for and a noun could be replaced, grey nothing.
  if (madeUp > 0 && words.some((w) => isListWord('noun', w))) return undefined;
  return words;
}

const show = (to: string) => (to === '' ? '–' : to);

/**
 * The separator every password uses, or none while the requirements are
 * invalid. When Auto draws from several, none: a swap is skipped only on the
 * passwords whose drawn separator it would produce, and used on the rest.
 */
function separatorInUse(req: Requirements): string {
  const choices = attempt(() => separatorsFor(req), []);
  return choices.length === 1 ? choices[0]! : '';
}

export const TwistsPanel = memo(function TwistsPanel({ req, onReqChange, settings, onSettingsChange, relevant, typingMode = defaultTypingMode() }: Props) {
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [error, setError] = useState<string>();

  const disabled = new Set(settings.disabled);
  const separator = separatorInUse(req);

  /**
   * How a swap stands: whether its letters are in the sentence, the classes that say so and that the rules skip it
   * (the core's reason, mappingBlock), and the tooltip that says which.
   */
  const standing = (m: Pick<Mapping, 'from' | 'to'>) => {
    const why = mappingBlock(m, req, separator);
    const applies = relevant ? relevant(m) : true;
    return { usable: !why && applies, applies, marks: `${why ? ' blocked' : ''}${applies ? '' : ' irrelevant'}`, title: !applies ? plain('web.swaps.notInSentence', { from: m.from }) : why && plain('web.swaps.skipped', { why }) };
  };

  const toggle = (key: string) =>
    onSettingsChange({
      ...settings,
      disabled: disabled.has(key) ? settings.disabled.filter((k) => k !== key) : [...settings.disabled, key],
    });

  const add = (e: React.FormEvent) => {
    e.preventDefault();
    const f = from.trim().toLowerCase();
    const problem = customMappingProblem({ from: f, to }, settings.custom);
    if (problem) {
      setError(problem.message);
      return;
    }
    onSettingsChange({ ...settings, custom: [...settings.custom, { from: f, to }] });
    setFrom('');
    setTo('');
    setError(undefined);
  };

  // On: switched on, usable under these rules, and able to apply to what is being made.
  const enabledCount = [...builtInMappings().filter((m) => !disabled.has(mappingKey(m))), ...settings.custom].filter((m) => standing(m).usable).length;

  return (
    <section className="panel twists">
      <h2>{plain('web.swaps.heading')}</h2>
      <p className="hint">
        <Message id="web.swaps.intro" />
      </p>

      <fieldset>
        <legend>{profileLabels().twists}</legend>
        <Segmented className="segmented four" options={countOptions(limits().maxTwists)} value={req.twists} onPick={(twists) => onReqChange({ ...req, twists })} />
        <ModeChanged option="twists" req={req} typingMode={typingMode} onChange={onReqChange} />
      </fieldset>

      <fieldset>
        <legend>
          {plain('web.swaps.mappings')} <span className="count">{plain('web.swaps.on', { n: enabledCount })}</span>
        </legend>
        {relevant && <p className="hint">{plain('web.swaps.greyed')}</p>}
        {builtInSets().map((set) => (
          <div className="mapping-group" key={set.id}>
            <h3>{set.label}</h3>
            <div className="mappings">
              {mappingsOf(set.id).map((m) => {
                const key = mappingKey(m);
                const on = !disabled.has(key);
                const { applies, marks, title } = standing(m);
                return (
                  <button
                    type="button"
                    key={key}
                    className={`mapping${on ? ' on' : ''}${marks}`}
                    aria-pressed={on}
                    disabled={!applies}
                    title={title || plain(on ? 'web.swaps.onTitle' : 'web.swaps.offTitle')}
                    onClick={() => toggle(key)}
                  >
                    {m.from}→{show(m.to)}
                  </button>
                );
              })}
            </div>
          </div>
        ))}

        <div className="mapping-group">
          <h3>{kindLabel('custom')}</h3>
          {settings.custom.length > 0 && (
            <div className="mappings">
              {settings.custom.map((m) => {
                const { marks, title } = standing(m);
                return (
                  <span key={mappingKey(m)} className={`mapping on custom${marks}`} title={title}>
                    {m.from}→{show(m.to)}
                    <button
                      type="button"
                      aria-label={plain('web.swaps.remove', { from: m.from, to: show(m.to) })}
                      onClick={() =>
                        onSettingsChange({ ...settings, custom: settings.custom.filter((c) => mappingKey(c) !== mappingKey(m)) })
                      }
                    >
                      ×
                    </button>
                  </span>
                );
              })}
            </div>
          )}
          <form
            className="add-mapping"
            onSubmit={add}
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.stopPropagation(); // Enter here adds the mapping, never submits the draft
            }}
          >
            <input aria-label={plain('web.swaps.replace')} placeholder={plain('web.swaps.replacePlaceholder')} value={from} onChange={(e) => setFrom(e.target.value)} spellCheck={false} />
            <span>→</span>
            <input aria-label={plain('web.swaps.with')} placeholder={plain('web.swaps.withPlaceholder')} value={to} onChange={(e) => setTo(e.target.value)} spellCheck={false} />
            <button type="submit">{plain('web.swaps.add')}</button>
          </form>
          {error && <p className="field-error">{error}</p>}
          <p className="hint">{plain('web.swaps.customHint')}</p>
        </div>
      </fieldset>

      <button
        type="button"
        className="ghost reset"
        onClick={() => onSettingsChange(DEFAULT_MAPPING_SETTINGS)}
        disabled={settings.disabled.length === 0 && settings.custom.length === 0}
      >
        {plain('web.swaps.reset')}
      </button>
    </section>
  );
});
