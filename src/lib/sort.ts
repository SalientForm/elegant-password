// How suggestions are ordered on screen: most memorable first, easiest to
// type first (the default), or strongest first (by the Strength score, not
// the session's bits). Pure, and stable for ties.

import type { Suggestion } from './generate';

export type SortOrder = 'memorability' | 'difficulty' | 'strength';
export const SORT_ORDERS: readonly SortOrder[] = ['memorability', 'difficulty', 'strength'];
export const DEFAULT_SORT: SortOrder = 'difficulty';

type Sortable = Pick<Suggestion, 'strength' | 'difficulty' | 'memorability'>;

/** Each key's comparison: the most memorable, the easiest to type, the strongest first. */
const BY: Record<SortOrder, (a: Sortable, b: Sortable) => number> = {
  memorability: (a, b) => b.memorability - a.memorability,
  difficulty: (a, b) => a.difficulty.score - b.difficulty.score,
  strength: (a, b) => b.strength - a.strength,
};
/** The keys that break an order's ties, in turn. */
const THEN: Record<SortOrder, readonly SortOrder[]> = { memorability: ['difficulty', 'strength'], difficulty: ['strength', 'memorability'], strength: ['difficulty', 'memorability'] };

/** Sorted by the order's key, then its tie-breakers; what is still tied stays in the order it came (the sort is stable). */
export function sortSuggestions<T extends Sortable>(suggestions: readonly T[], order: SortOrder): T[] {
  const keys = [order, ...THEN[order]].map((key) => BY[key]);
  return [...suggestions].sort((a, b) => keys.map((by) => by(a, b)).find((d) => d !== 0) ?? 0);
}
