// The choices a user picks from, with the words each front end shows for
// them: the web form's buttons and hints, the CLI's flags and the wizard's
// menus all read these lists, so a label or a hint changes everywhere at
// once. First among them the app modes: what kind of password the app makes.
// Sentences is the only one until Keyboard patterns is built (docs/TODO.md,
// EP-2); building it adds a value here and to a configuration's app-mode, not
// a key. The typing modes (difficulty.ts) serve every app mode.

import type { LengthTag } from './fluff';
import type { ShrinkStyle } from './fromSentence';
import { catalog, derived, type Catalog } from './catalog';
import type { Comfort } from './grammar';
import { autoSymbols, separatorBits, separatorsFor, type Requirements } from './generate';
import { isFarShift, isPinkyStretch } from './keyboard';
import type { SortOrder } from './pipeline';
import { plain, type MessageParams } from './messages';
import type { APP_MODE_IDS } from '../catalog/schema';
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

export type AppMode = (typeof APP_MODE_IDS)[number];

/** A choice as presets.json lists it, its value its id, its label and hint the messages they name (the hint filled in with `params`). */
const valued = <T extends string>(
  list: readonly { readonly id: T; readonly aliases: readonly string[]; readonly label: string; readonly hint: string }[],
  params?: (id: T) => MessageParams,
): NamedChoice<T>[] => list.map((c) => ({ id: c.id, aliases: c.aliases, value: c.id, label: plain(c.label), hint: plain(c.hint, params?.(c.id)) }));

/** The choices of one kind (presets.json), built once for each catalogue. */
const listed = <T>(key: string, build: (choices: Catalog['shared']['presets']['choices'], c: Catalog) => T): (() => T) => () => derived(`choices.${key}`, (c) => build(c.shared.presets.choices, c));

/** The app modes: what kind of password the app makes. */
export const appModes = listed('appModes', (l): readonly { id: AppMode; aliases: readonly string[]; label: string; hint: string }[] =>
  l.appModes.map((m) => ({ id: m.id, aliases: m.aliases, label: plain(m.label), hint: plain(m.hint) })),
);

export const defaultAppMode = (): AppMode => catalog().shared.presets.choices.defaultAppMode;

const percent = (share: number) => `${Math.round(share * 100)}%`;

/** The typing comforts, strictest first, each hint naming the share of words it keeps ({share}) or drops ({dropped}). */
export const comfortChoices = listed('comforts', (l, c): readonly NamedChoice<Comfort>[] =>
  valued(l.comforts, (id) => {
    const share = c.shared.presets.comfortShares[id];
    return { share: percent(share), dropped: percent(1 - share) };
  }),
);

export const comfortLabel = (comfort: Comfort) => comfortChoices().find((c) => c.value === comfort)!.label;

/** The separators that are not a symbol: Auto, a space, or none. */
export const separatorKinds = listed('separators', (l): readonly NamedChoice<string>[] => l.separators.map((c) => ({ id: c.id, aliases: c.aliases, value: c.value, label: plain(c.label), hint: plain(c.hint) })));

/** True when the separator is one symbol rather than Auto, Space or None. */
export const isSymbolSeparator = (separator: string) => !separatorKinds().some((c) => c.value === separator);

export interface SeparatorChoice extends Choice<string> {
  /** Why these rules rule the choice out (separatorProblem), or undefined when it can be used. */
  problem?: string;
}

/** Every separator these rules could take: Auto, Space, None, then each allowed keyboard symbol, each with why it cannot be used, if it cannot. */
export function separatorChoices(req: Pick<Requirements, 'allowSpaces' | 'allowedSymbols'>): SeparatorChoice[] {
  const kinds = separatorKinds().map(({ value, label, hint }) => ({ value, label, hint, problem: separatorProblem(value, req) }));
  const symbols = allowedSymbolSet(req).map((c) => ({ value: c, label: plain('core.text.quote', { text: c }), hint: plain('core.separator.joinedWith', { separator: c }), problem: separatorProblem(c, req) }));
  return [...kinds, ...symbols];
}

/** How a separator reads in a sentence. */
export const describeSeparator = (separator: string) =>
  separator === ' ' ? plain('core.separator.aSpace') : separator === '' ? plain('core.separator.noneRunTogether') : plain('core.text.quote', { text: separator });

/** Symbols as a sentence lists them: "\";\" \".\" \",\"". */
const quoted = (symbols: readonly string[]) => symbols.map((c) => plain('core.text.quote', { text: c })).join(' ');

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
        ? plain('core.separator.note.autoMany', { n: choices.length, bits: separatorBits(choices).toFixed(1) })
        : plain('core.separator.note.autoOne', { separator: describeSeparator(choices[0]!) });
    const text = plain('core.separator.note.auto', { under, symbols: drawable.length ? quoted(drawable) : plain('core.separator.note.noneHere') });
    return { text, kind: 'auto' };
  }
  if (req.separator === ' ') return { text: plain('core.separator.note.space'), kind: 'space' };
  if (req.separator === '') return { text: plain('core.separator.note.none'), kind: 'none' };
  // Anything else is a symbol.
  if (req.avoidPinkyStretch && isPinkyStretch(req.separator)) return { text: plain('core.separator.note.stretch', { separator: req.separator }), kind: 'stretch' };
  if (req.shiftReach && isFarShift(req.separator)) return { text: plain('core.separator.note.far', { separator: req.separator }), kind: 'far' };
  return { text: plain('core.separator.note.symbol', { separator: req.separator }), kind: 'symbol' };
}

/** The orders suggestions can be shown in, with the toggle's words. */
export const sortChoices = listed('sorts', (l): readonly NamedChoice<SortOrder>[] => valued(l.sorts));

/** How fitting shrinks a sentence's long words. */
export const shrinkChoices = listed('shrinks', (l): readonly NamedChoice<ShrinkStyle>[] => valued(l.shrinks));

/** The tag that ends a sentence's padding. */
export const lengthTagChoices = listed('lengthTags', (l): readonly NamedChoice<LengthTag>[] => valued(l.lengthTags));
