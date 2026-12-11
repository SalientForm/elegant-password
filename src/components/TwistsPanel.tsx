import { memo, useState } from 'react';
import { mappingBlock, MAX_TWISTS, type Requirements, separatorsFor } from '../lib/generate';
import { easedText } from '../lib/ease';
import { isListWord } from '../lib/grammar';
import { normalizeSentence } from '../lib/text';
import { PROFILE_LABELS } from '../lib/modeProfiles';
import { customMappingProblem, DEFAULT_MAPPING_SETTINGS, type MappingSettings } from '../lib/mappingSettings';
import { BUILT_IN_KINDS, BUILT_IN_MAPPINGS, MAPPING_KIND_LABELS, mappingKey, type Mapping } from '../lib/twists';
import { DEFAULT_TYPING_MODE, type TypingMode } from '../lib/difficulty';
import { ModeChanged } from './ModeChanged';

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
  try {
    const choices = separatorsFor(req);
    return choices.length === 1 ? choices[0]! : '';
  } catch {
    return '';
  }
}

export const TwistsPanel = memo(function TwistsPanel({ req, onReqChange, settings, onSettingsChange, relevant, typingMode = DEFAULT_TYPING_MODE }: Props) {
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [error, setError] = useState<string>();

  const disabled = new Set(settings.disabled);
  const separator = separatorInUse(req);

  /** Why a mapping cannot be used with the current requirements, if it cannot: the core's reason (mappingBlock). */
  const blocked = (m: Pick<Mapping, 'to'>): string | undefined => mappingBlock(m, req, separator);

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

  const groups = BUILT_IN_KINDS.map((kind) => ({
    kind,
    mappings: BUILT_IN_MAPPINGS.filter((m) => m.kind === kind),
  }));
  // On: switched on, usable under these rules, and able to apply to what is being made.
  const usable = (m: Mapping) => !blocked(m) && (relevant ? relevant(m) : true);
  const enabledCount = BUILT_IN_MAPPINGS.filter((m) => !disabled.has(mappingKey(m)) && usable(m)).length + settings.custom.filter((m) => usable({ ...m, kind: 'custom' })).length;

  return (
    <section className="panel twists">
      <h2>Swaps</h2>
      <p className="hint">
        Symbol swaps and misspellings dropped onto random letters, like <code>amber → @mber</code>. Where they land is
        random, so each one adds strength.
      </p>

      <fieldset>
        <legend>{PROFILE_LABELS.twists}</legend>
        <div className="segmented four">
          {Array.from({ length: MAX_TWISTS + 1 }, (_, n) => (
            <button
              type="button"
              key={n}
              className={req.twists === n ? 'active' : ''}
              aria-pressed={req.twists === n}
              onClick={() => onReqChange({ ...req, twists: n })}
            >
              {n === 0 ? 'None' : n}
            </button>
          ))}
        </div>
        <ModeChanged option="twists" req={req} typingMode={typingMode} onChange={onReqChange} />
      </fieldset>

      <fieldset>
        <legend>
          Mappings <span className="count">{enabledCount} on</span>
        </legend>
        {relevant && <p className="hint">A greyed swap's letters are not in the sentence, so it cannot apply.</p>}
        {groups.map((g) => (
          <div className="mapping-group" key={g.kind}>
            <h3>{MAPPING_KIND_LABELS[g.kind]}</h3>
            <div className="mappings">
              {g.mappings.map((m) => {
                const key = mappingKey(m);
                const why = blocked(m);
                const applies = relevant ? relevant(m) : true;
                return (
                  <button
                    type="button"
                    key={key}
                    className={`mapping${disabled.has(key) ? '' : ' on'}${why ? ' blocked' : ''}${applies ? '' : ' irrelevant'}`}
                    aria-pressed={!disabled.has(key)}
                    disabled={!applies}
                    title={!applies ? `“${m.from}” is not in the sentence` : why ? `Skipped: ${why}` : disabled.has(key) ? 'Off: click to use' : 'On: click to skip'}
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
          <h3>{MAPPING_KIND_LABELS.custom}</h3>
          {settings.custom.length > 0 && (
            <div className="mappings">
              {settings.custom.map((m) => {
                const why = blocked(m);
                const applies = relevant ? relevant(m) : true;
                return (
                  <span key={mappingKey(m)} className={`mapping on custom${why ? ' blocked' : ''}${applies ? '' : ' irrelevant'}`} title={!applies ? `“${m.from}” is not in the sentence` : why && `Skipped: ${why}`}>
                    {m.from}→{show(m.to)}
                    <button
                      type="button"
                      aria-label={`Remove ${m.from} to ${show(m.to)}`}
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
            <input aria-label="Replace" placeholder="replace" value={from} onChange={(e) => setFrom(e.target.value)} spellCheck={false} />
            <span>→</span>
            <input aria-label="With" placeholder="with" value={to} onChange={(e) => setTo(e.target.value)} spellCheck={false} />
            <button type="submit">Add</button>
          </form>
          {error && <p className="field-error">{error}</p>}
          <p className="hint">Leave “with” empty to drop the letters. Saved in this browser.</p>
        </div>
      </fieldset>

      <button
        type="button"
        className="ghost reset"
        onClick={() => onSettingsChange(DEFAULT_MAPPING_SETTINGS)}
        disabled={settings.disabled.length === 0 && settings.custom.length === 0}
      >
        Reset mappings to defaults
      </button>
    </section>
  );
});
