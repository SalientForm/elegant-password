// Sentence templates. Every password is one of these shapes filled with
// random words, so it always reads as a grammatical statement:
//
//   adj noun adv verb num adj noun prep adj noun end
//   "sleepy otters gently paint 7 rusty boats near quiet lakes tonight"

import type { SLOTS } from '../catalog/schema';
import { Capped } from './cache';
import { catalog, derived } from './catalog';
import { easedText } from './ease';
import { rollRows, wordCost } from './keyboard';
import { twoLetter } from './language';
import { plain } from './messages';

/** A sentence's slots: a number, a part of speech a word list fills, or the joiner of two clauses. */
export type Slot = (typeof SLOTS)[number];

/** The installed language's grammar (grammar.json): its clauses, phrase starts, number range and placements, pools, priorities and labels. */
export const grammar = () => catalog().language.grammar;
/** Each slot's name (grammar.json's slotLabels), as the plan's breakdown and the word chips show it. */
export const slotLabels = (): Readonly<Record<Slot, string>> => derived('grammar.slotLabels', (c) => Object.fromEntries(Object.entries(c.language.grammar.slotLabels).map(([slot, id]) => [slot, plain(id)])) as Record<Slot, string>);

export interface Template {
  slots: readonly Slot[];
}

/**
 * Every sentence shape, before its number: each clause (grammar.json), then
 * every two joined by the joiner, the first long enough to take a second.
 */
export const templates = (): readonly Template[] =>
  derived('grammar.templates', ({ language: { grammar: g } }) => {
    const joinable = g.clauses.filter((c) => c.length >= g.joinedFirstClauseWords);
    return [...g.clauses, ...joinable.flatMap((first) => g.clauses.map((second): Slot[] => [...first, 'and', ...second]))].map((slots) => ({ slots }));
  });

/**
 * The template with a number placed in front of each noun phrase in turn:
 * "7 sleepy otters ...", "... paint 7 rusty boats", "... near 7 lakes" (the
 * slots a number goes before and what a noun phrase follows are the
 * grammar's). Nouns are plural and numbers start at 2, so every placement
 * stays grammatical.
 */
export const numberPlacements = ({ slots }: Template): Template[] => {
  const { phraseStarts, numberPlacements: before } = grammar();
  return slots.flatMap((slot, i) => {
    const startsPhrase = before.includes(slot as (typeof before)[number]) && phraseStarts.includes(slots[i - 1] ?? null);
    return startsPhrase ? [{ slots: [...slots.slice(0, i), 'num' as const, ...slots.slice(i)] }] : [];
  });
};

/** Every shape a sentence is drawn in: each template bare, then with its number at each place it can take. `placements` is how many places that was: 1 for a bare template. */
export const shapes = (): readonly (Template & { placements: number })[] =>
  derived('grammar.shapes', () =>
    templates().flatMap((bare) => {
      const placed = numberPlacements(bare);
      return [{ ...bare, placements: 1 }, ...placed.map((shape) => ({ ...shape, placements: placed.length }))];
    }),
  );

/** How a slot is typed: a whole word, a number, a capital initial, two letters, or a made-up noun. */
export type Form = 'word' | 'num' | 'initial' | 'shorthand' | 'madeUp';

/**
 * How each slot is typed when this many words take a short form. Each form
 * takes the first whole words by a fixed priority of their slots
 * (grammar.json's slotPriorities, so the choice itself adds no strength and costs none to count): the first nouns
 * are made up, capital initials avoid them, and two-letter words avoid both.
 */
export function formsOf(slots: readonly Slot[], counts: { madeUp: number; initials: number; shorthand: number }): Form[] {
  const forms: Form[] = slots.map((slot) => (slot === 'num' ? 'num' : 'word'));
  const take = (form: Form, count: number, priority: readonly Slot[]) => {
    for (const kind of count > 0 ? priority : []) {
      slots.forEach((slot, i) => {
        if (slot === kind && forms[i] === 'word' && count-- > 0) forms[i] = form;
      });
    }
  };
  const priority = grammar().slotPriorities;
  take('madeUp', counts.madeUp, ['noun']);
  take('initial', counts.initials, priority.initial);
  take('shorthand', counts.shorthand, priority.shorthand);
  return forms;
}

/**
 * Every key roll: letters next to each other along one row under one hand
 * ("ert", "dfg", "lkj": the layout's roll rows, keyboard.ts), either
 * direction, 2-4 keys long, in sorted order. Made-up nouns are made of them.
 */
export const keyRolls = (): readonly string[] =>
  derived('grammar.keyRolls', () => {
    const out = new Set<string>();
    for (const row of rollRows()) {
      for (let len = 2; len <= 4; len++) {
        for (let i = 0; i + len <= row.length; i++) {
          const seg = row.slice(i, i + len);
          out.add(seg);
          out.add([...seg].reverse().join(''));
        }
      }
    }
    return [...out].sort();
  });

/** Each slot's full word list: the list its pool names (grammar.json, words.json), and the joiner. */
const rawPools = (): Record<Exclude<Slot, 'num'>, readonly string[]> =>
  derived('grammar.rawPools', ({ language: { words, grammar: g } }) => ({
    ...(Object.fromEntries(Object.entries(g.pools).map(([slot, list]) => [slot, words[list]])) as Record<keyof typeof g.pools, readonly string[]>),
    and: [g.joiner],
  }));
const listSets = () => derived('grammar.listSets', () => new Map(Object.entries(rawPools()).map(([slot, words]) => [slot, new Set(words)])));

/**
 * Whether a word, as written, is on its slot's full list: before any comfort
 * share is taken, so a word stays on its list whatever the comfort setting.
 */
export const isListWord = (slot: Exclude<Slot, 'num'>, word: string): boolean => listSets().get(slot)!.has(word);

/**
 * Every made-up noun: one or two key rolls joined ("ertdfg"), as long as a
 * word on the lists (words.json's word length, 3-8 letters), in all
 * lowercase or ALL CAPS (never mixed). Treated as nouns.
 */
export const madeUpNouns = (): readonly string[] =>
  derived('grammar.madeUpNouns', ({ language: { words: lists } }) => {
    const rolls = keyRolls();
    const joined = new Set([...rolls, ...rolls.flatMap((a) => rolls.map((b) => a + b))]);
    // A roll that spells a real word on the lists ("pods") is that word, never a made-up noun: read back, it
    // would be taken for one, and a kept sentence holding the word refused for a made-up noun it never had.
    const sets = [...listSets().values()];
    const real = (w: string) => sets.some((list) => list.has(w));
    const { min, max } = lists.wordLength;
    const words = [...joined].filter((w) => w.length >= min && w.length <= max && !real(w)).sort();
    return [...words, ...words.map((w) => w.toUpperCase())];
  });

const madeUpSet = () => derived('grammar.madeUpSet', () => new Set(madeUpNouns()));
export const isMadeUpNoun = (word: string) => madeUpSet().has(word);

/** The distinct two-letter forms a pool can produce: what a two-letter slot really chooses from. */
export const twoLettersOf = (pool: readonly string[]): string[] => [...new Set(pool.map(twoLetter))].sort();

/** The distinct capital initials a word pool can produce: what an initial slot really chooses from. */
export const initialsOf = (pool: readonly string[]): string[] => [...new Set(pool.map((w) => w[0]!.toUpperCase()))].sort();

/** A typing comfort: how much of each word pool it keeps (presets.json's comfortShares). */
export type Comfort = keyof ReturnType<typeof comfortShares>;

/** Share of each word pool kept at each comfort, easiest-to-type words first. */
export const comfortShares = () => catalog().shared.presets.comfortShares;

/** The typing comfort levels, strictest first: the ones the word pools are cut for. */
export const comforts = (): readonly Comfort[] => derived('grammar.comforts', () => Object.keys(comfortShares()) as Comfort[]);

/**
 * The leading number. For one digit (or none) it is the grammar's number
 * range; for n digits it is every n-digit number, so the digit count is
 * guaranteed. Every one of them is built, ten times as many for each digit
 * more, so never for more digits than the tool draws (maxDigits).
 */
function numbers(minDigits: number): string[] {
  const { maxDigits, numberRange } = grammar();
  if (minDigits > maxDigits) throw new RangeError(`The tool's numbers have at most ${maxDigits} digits, not ${minDigits}.`);
  const lo = minDigits <= 1 ? numberRange.min : 10 ** (minDigits - 1);
  const hi = minDigits <= 1 ? numberRange.max : 10 ** minDigits - 1;
  return Array.from({ length: hi - lo + 1 }, (_, i) => String(lo + i));
}

/** The easiest-to-type share of a pool, never fewer than the grammar's minPool (so small lists keep some variety); `typed` gives the spelling to rank by. */
function easiest(words: readonly string[], share: number, typed: (w: string) => string = (w) => w): readonly string[] {
  if (share >= 1) return words;
  return words
    .map((w) => ({ w, cost: wordCost(typed(w)) }))
    .sort((a, b) => a.cost - b.cost || a.w.localeCompare(b.w))
    .slice(0, Math.max(grammar().minPool, Math.round(words.length * share)))
    .map((x) => x.w);
}

/** Every set of pools made for the catalogue: one per comfort level, digit count and family, so few that it is never full. */
const poolCache = () => derived('grammar.pools', () => new Capped<Record<Slot, readonly string[]>>(Infinity));

/**
 * Word and number pools filtered to the easiest-to-type share for a
 * comfort level. The joiner is never filtered. With `eased`, words are
 * ranked as they are typed with their deliberate swaps (see ease.ts), so a
 * word that one fixed misspelling makes easy stays in; the pools still hold
 * the words as written, and keep the same sizes.
 */
export function pools(comfort: Comfort, minDigits = 1, eased = false): Record<Slot, readonly string[]> {
  return poolCache().take(`${comfort}:${minDigits}:${eased ? 1 : 0}`, () => {
    const share = comfortShares()[comfort];
    const words = Object.entries(rawPools()).map(([slot, list]) => [slot, slot === 'and' ? list : easiest(list, share, eased ? easedText : undefined)]);
    // Numbers are ranked like words: close-together digits ("357") beat far-apart ones ("129").
    return { num: easiest(numbers(minDigits), share), ...Object.fromEntries(words) } as Record<Slot, readonly string[]>;
  });
}
