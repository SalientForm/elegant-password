// The choices a user picks from, with the words each front end shows for
// them: the web form's buttons and hints, the CLI's flags and the wizard's
// menus all read these lists, so a label or a hint changes everywhere at
// once. First among them the app modes: what kind of password the app makes.
// Sentences is the only one until Keyboard patterns is built (docs/TODO.md,
// EP-2); building it adds a value here and to a configuration's app-mode, not
// a key. The typing modes (difficulty.ts) serve every app mode.

import type { LengthTag } from './fluff';
import type { ShrinkStyle } from './fromSentence';
import { bundled } from './catalog';
import type { Comfort } from './grammar';
import { autoSymbols, separatorBits, separatorsFor, type Requirements } from './generate';
import { isFarShift, isPinkyStretch } from './keyboard';
import type { SortOrder } from './pipeline';
import { allowedSymbolSet, separatorProblem } from './validation';

export interface Choice<T> {
  value: T;
  label: string;
  /** A sentence about the choice, for a tooltip or a menu hint. */
  hint: string;
}

/**
 * A choice with a stable name: `id` is how a configuration names it, never
 * made from its label, so a label in another language renames nothing;
 * `aliases` are other names it is also taken by.
 */
export interface NamedChoice<T> extends Choice<T> {
  id: string;
  aliases: readonly string[];
}

export type AppMode = 'sentences';

export const APP_MODES: readonly { id: AppMode; aliases: readonly string[]; label: string; hint: string }[] = [
  { id: 'sentences', aliases: [], label: 'Sentences', hint: 'A password made from a sentence: one drawn for you, or your own.' },
];

export const DEFAULT_APP_MODE: AppMode = 'sentences';

const percent = (share: number) => `${Math.round(share * 100)}%`;

/**
 * The bundled catalogue's comfort shares (presets.json), which the hints
 * below name: the choices are built when this module loads, before startup
 * installs a catalogue, until they come into the catalogue with the presets
 * (EP-M2.1 phase 5).
 */
const COMFORT_SHARE = bundled().shared.presets.comfortShares;

export const COMFORT_CHOICES: readonly NamedChoice<Comfort>[] = [
  { id: 'strict', aliases: [], value: 'strict', label: 'Strict', hint: `Only the easiest ${percent(COMFORT_SHARE.strict)} of words. Smoothest to type, a little longer.` },
  { id: 'balanced', aliases: [], value: 'balanced', label: 'Balanced', hint: `Drops the ${percent(1 - COMFORT_SHARE.balanced)} of words with the most awkward reaches.` },
  { id: 'relaxed', aliases: [], value: 'relaxed', label: 'Relaxed', hint: 'Every word. Shortest for a given strength.' },
];

export const comfortLabel = (comfort: Comfort) => COMFORT_CHOICES.find((c) => c.value === comfort)!.label;

/** The separators that are not a symbol: Auto, a space, or none. */
export const SEPARATOR_KINDS: readonly NamedChoice<string>[] = [
  { id: 'auto', aliases: [], value: 'auto', label: 'Auto', hint: 'A symbol drawn at random for each password from those the site allows that are comfortable to type (never @ ! |, which read as letters), else a space, else none' },
  { id: 'space', aliases: [], value: ' ', label: 'Space', hint: 'A space, typed with the thumb' },
  { id: 'none', aliases: [], value: '', label: 'None', hint: 'The words run together' },
];

/** True when the separator is one symbol rather than Auto, Space or None. */
export const isSymbolSeparator = (separator: string) => !SEPARATOR_KINDS.some((c) => c.value === separator);

export interface SeparatorChoice extends Choice<string> {
  /** Why these rules rule the choice out (separatorProblem), or undefined when it can be used. */
  problem?: string;
}

/** Every separator these rules could take: Auto, Space, None, then each allowed keyboard symbol, each with why it cannot be used, if it cannot. */
export function separatorChoices(req: Pick<Requirements, 'allowSpaces' | 'allowedSymbols'>): SeparatorChoice[] {
  const kinds = SEPARATOR_KINDS.map(({ value, label, hint }) => ({ value, label, hint, problem: separatorProblem(value, req) }));
  const symbols = allowedSymbolSet(req).map((c) => ({ value: c, label: `"${c}"`, hint: `Words are joined with "${c}"`, problem: separatorProblem(c, req) }));
  return [...kinds, ...symbols];
}

/** How a separator reads in a sentence. */
export const describeSeparator = (separator: string) => (separator === ' ' ? 'a space' : separator === '' ? 'none, so the words run together' : `"${separator}"`);

/** Symbols as a sentence lists them: "\";\" \".\" \",\"". */
const quoted = (symbols: readonly string[]) => symbols.map((c) => `"${c}"`).join(' ');

export interface SeparatorNote {
  text: string;
  /** Which case: a plain symbol is the one the form adds how to undo it to ("Clear the box for Auto."). */
  kind: 'auto' | 'space' | 'none' | 'stretch' | 'far' | 'symbol';
}

/** What the chosen separator means under these rules: the form's hint under the separator, and the wizard's. */
export function separatorNote(req: Requirements): SeparatorNote {
  if (req.separator === 'auto') {
    const choices = separatorsFor(req);
    const drawable = autoSymbols(req);
    const under =
      choices.length > 1
        ? `one of ${choices.length} symbols under these rules, which adds ${separatorBits(choices).toFixed(1)} bits`
        : `${describeSeparator(choices[0]!)} under these rules`;
    const text = `Auto: ${under}. It is a symbol drawn at random, once for each password, from those the site allows that are comfortable to type and that do not read as a vowel (${drawable.length ? quoted(drawable) : 'none here'}), else a space, else none.`;
    return { text, kind: 'auto' };
  }
  if (req.separator === ' ') return { text: 'A space: typed with the thumb.', kind: 'space' };
  if (req.separator === '') return { text: 'None: the words run together.', kind: 'none' };
  // Anything else is a symbol.
  if (req.avoidPinkyStretch && isPinkyStretch(req.separator)) return { text: `"${req.separator}" is a pinky stretch; kept because you chose it.`, kind: 'stretch' };
  if (req.shiftReach && isFarShift(req.separator)) return { text: `"${req.separator}" needs a Shift key out of one hand's reach; kept because you chose it.`, kind: 'far' };
  return { text: `Words are joined with "${req.separator}".`, kind: 'symbol' };
}

/** The orders suggestions can be shown in, with the toggle's words. */
export const SORT_CHOICES: readonly NamedChoice<SortOrder>[] = [
  { id: 'memorability', aliases: [], value: 'memorability', label: 'Memorability', hint: 'Most memorable first' },
  { id: 'difficulty', aliases: [], value: 'difficulty', label: 'Difficulty', hint: 'Easiest to type first' },
  { id: 'strength', aliases: [], value: 'strength', label: 'Strength', hint: 'Strongest first' },
];

/** How fitting shrinks a sentence's long words. */
export const SHRINK_CHOICES: readonly NamedChoice<ShrinkStyle>[] = [
  { id: 'none', aliases: ['keep'], value: 'none', label: 'Keep', hint: 'Words stay whole unless the target length needs them shorter.' },
  { id: 'vowels', aliases: [], value: 'vowels', label: 'Drop vowels', hint: 'sweets → swts, jupiter → jptr' },
  { id: 'ends', aliases: [], value: 'ends', label: 'First + last', hint: 'Two letters, first and last consonant: jupiter → jr, piece → pc' },
];

/** The tag that ends a sentence's padding. */
export const LENGTH_TAG_CHOICES: readonly NamedChoice<LengthTag>[] = [
  { id: 'total', aliases: [], value: 'total', label: '%total: the whole length (%50 = 50 characters in all)', hint: 'The tag says the whole length.' },
  { id: 'factor', aliases: [], value: 'factor', label: '@factor: a number that divides the length before it (@3)', hint: 'The tag gives a number that divides the length before it.' },
  { id: 'none', aliases: [], value: 'none', label: 'None', hint: 'Padding goes untagged.' },
];
