// Sentence templates. Every password is one of these shapes filled with
// random words, so it always reads as a grammatical statement:
//
//   adj noun adv verb num adj noun prep adj noun end
//   "sleepy otters gently paint 7 rusty boats near quiet lakes tonight"

import { Capped } from './cache';
import { derived } from './catalog';
import { easedText } from './ease';
import { rollRows, wordCost } from './keyboard';
import { vowelsPattern } from './text';

export type Slot = 'num' | 'adj' | 'noun' | 'verb' | 'adv' | 'end' | 'prep' | 'and';

export const SLOT_LABELS: Record<Slot, string> = {
  num: 'number',
  adj: 'adjective',
  noun: 'noun',
  verb: 'verb',
  adv: 'adverb',
  end: 'ending',
  prep: 'preposition',
  and: 'joiner',
};

export interface Template {
  slots: readonly Slot[];
}

// Clauses in increasing length. Each one is still a complete sentence.
export const CLAUSES: readonly (readonly Slot[])[] = [
  ['noun', 'verb', 'noun'],
  ['adj', 'noun', 'verb', 'noun'],
  ['adj', 'noun', 'verb', 'adj', 'noun'],
  ['adj', 'noun', 'adv', 'verb', 'adj', 'noun'],
  ['adj', 'noun', 'adv', 'verb', 'adj', 'noun', 'end'],
  ['adj', 'noun', 'adv', 'verb', 'adj', 'noun', 'prep', 'noun'],
  ['adj', 'noun', 'adv', 'verb', 'adj', 'noun', 'prep', 'adj', 'noun'],
  ['adj', 'noun', 'adv', 'verb', 'adj', 'noun', 'prep', 'adj', 'noun', 'end'],
];

/** Every sentence shape: single clauses and two clauses joined by "and". */
export const templates = (): Template[] =>
  [...CLAUSES, ...CLAUSES.slice(1).flatMap((first) => CLAUSES.map((second): Slot[] => [...first, 'and', ...second]))].map((slots) => ({ slots }));

/**
 * The template with a number placed in front of each noun phrase in turn:
 * "7 sleepy otters ...", "... paint 7 rusty boats", "... near 7 lakes".
 * Nouns are plural and numbers start at 2, so every placement stays grammatical.
 */
export const numberPlacements = ({ slots }: Template): Template[] =>
  slots.flatMap((slot, i) => {
    const startsPhrase = (slot === 'adj' || slot === 'noun') && PHRASE_STARTS.includes(slots[i - 1]);
    return startsPhrase ? [{ slots: [...slots.slice(0, i), 'num' as const, ...slots.slice(i)] }] : [];
  });
/** What a noun phrase follows: nothing, a verb, a preposition or the joiner. */
const PHRASE_STARTS: readonly (Slot | undefined)[] = [undefined, 'verb', 'prep', 'and'];

/** Every shape a sentence is drawn in: each template bare, then with its number at each place it can take. `placements` is how many places that was: 1 for a bare template. */
export const SHAPES: readonly (Template & { placements: number })[] = templates().flatMap((bare) => {
  const placed = numberPlacements(bare);
  return [{ ...bare, placements: 1 }, ...placed.map((shape) => ({ ...shape, placements: placed.length }))];
});

/** Small words: these glue onto the next word when gluing is on. */
export const SMALL_SLOTS: readonly Slot[] = ['prep', 'and'];

// Which words become capital initials first: small words lose the least
// strength and meaning, nouns the most.
export const INITIAL_PRIORITY: readonly Slot[] = ['prep', 'and', 'adv', 'end', 'verb', 'adj', 'noun'];
// Which words are typed as two letters first: long words save the most.
export const SHORTHAND_PRIORITY: readonly Slot[] = ['adv', 'adj', 'noun', 'verb', 'end'];

/** How a slot is typed: a whole word, a number, a capital initial, two letters, or a made-up noun. */
export type Form = 'word' | 'num' | 'initial' | 'shorthand' | 'madeUp';

/**
 * How each slot is typed when this many words take a short form. Each form
 * takes the first whole words by a fixed priority of their slots (so the
 * choice itself adds no strength and costs none to count): the first nouns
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
  take('madeUp', counts.madeUp, ['noun']);
  take('initial', counts.initials, INITIAL_PRIORITY);
  take('shorthand', counts.shorthand, SHORTHAND_PRIORITY);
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

/** Each slot's full word list: the language's lists (words.json), and the joiner. */
const rawPools = (): Record<Exclude<Slot, 'num'>, readonly string[]> =>
  derived('grammar.rawPools', ({ language: { words } }) => ({
    adj: words.adjectives,
    noun: words.nouns,
    verb: words.verbs,
    adv: words.adverbs,
    end: words.endings,
    prep: words.prepositions,
    and: ['and'],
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

/**
 * A word as two letters: its first letter and its last consonant
 * ("jupiter" -> "jr", "piece" -> "pc", "gently" -> "gy"). Words with no
 * consonant after the first letter keep their last letter ("eau" -> "eu").
 */
export function twoLetter(word: string): string {
  if (word.length <= 2) return word;
  const rest = word.slice(1);
  return word[0]! + (rest.replace(vowelsPattern(), '').at(-1) ?? rest.at(-1)!);
}

/** The distinct two-letter forms a pool can produce: what a two-letter slot really chooses from. */
export const twoLettersOf = (pool: readonly string[]): string[] => [...new Set(pool.map(twoLetter))].sort();

/** The distinct capital initials a word pool can produce: what an initial slot really chooses from. */
export const initialsOf = (pool: readonly string[]): string[] => [...new Set(pool.map((w) => w[0]!.toUpperCase()))].sort();

export type Comfort = 'strict' | 'balanced' | 'relaxed';

/** Share of each word pool kept, easiest-to-type words first. */
export const COMFORT_SHARE: Record<Comfort, number> = {
  strict: 0.4,
  balanced: 0.7,
  relaxed: 1,
};

/** The typing comfort levels, strictest first: the ones the word pools are cut for. */
export const COMFORTS: readonly Comfort[] = Object.keys(COMFORT_SHARE) as Comfort[];

/** The leading number when at most one digit is required. It starts at 2 so plural nouns stay grammatical. */
export const NUMBER_RANGE = { min: 2, max: 99 } as const;

/** The most digits a number the tool draws has, and so the most a rule may require. */
export const MAX_DIGITS = 4;

/**
 * The leading number. For one digit (or none) it is NUMBER_RANGE; for n
 * digits it is every n-digit number, so the digit count is guaranteed.
 * Every one of them is built, ten times as many for each digit more, so
 * never for more digits than the tool draws.
 */
function numbers(minDigits: number): string[] {
  if (minDigits > MAX_DIGITS) throw new RangeError(`The tool's numbers have at most ${MAX_DIGITS} digits, not ${minDigits}.`);
  const lo = minDigits <= 1 ? NUMBER_RANGE.min : 10 ** (minDigits - 1);
  const hi = minDigits <= 1 ? NUMBER_RANGE.max : 10 ** minDigits - 1;
  return Array.from({ length: hi - lo + 1 }, (_, i) => String(lo + i));
}

// Pools never shrink below this, so small lists keep some variety.
export const MIN_POOL = 12;

/** The easiest-to-type share of a pool, never fewer than MIN_POOL; `typed` gives the spelling to rank by. */
function easiest(words: readonly string[], share: number, typed: (w: string) => string = (w) => w): readonly string[] {
  if (share >= 1) return words;
  return words
    .map((w) => ({ w, cost: wordCost(typed(w)) }))
    .sort((a, b) => a.cost - b.cost || a.w.localeCompare(b.w))
    .slice(0, Math.max(MIN_POOL, Math.round(words.length * share)))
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
    const share = COMFORT_SHARE[comfort];
    const words = Object.entries(rawPools()).map(([slot, list]) => [slot, slot === 'and' ? list : easiest(list, share, eased ? easedText : undefined)]);
    // Numbers are ranked like words: close-together digits ("357") beat far-apart ones ("129").
    return { num: easiest(numbers(minDigits), share), ...Object.fromEntries(words) } as Record<Slot, readonly string[]>;
  });
}
