// The one path from a user's settings to the passwords they are shown, for
// every front end. The web app and the CLI both build the engine's inputs
// with inputsFor, run them with runInputs (engine.ts), and order what
// comes back with presentSuggestions, so a change to any step reaches both
// or neither. src/boundaries.test.ts holds both front ends to it. The order
// the suggestions are shown in is here too (most memorable first, easiest to
// type first, or strongest first, by the Strength score and not the
// session's bits). How long one piece of that work may take is limits.json's
// slowMs: a plain number, since src/lib has no clock and each front end
// times its own work.

import type { SORT_ORDERS as SORT_ORDER_IDS } from '../catalog/schema';
import { catalog, derived } from './catalog';
import { difficultyIn, type TypingMode } from './difficulty';
import type { GenerateInputs } from './engine';
import type { SentenceOptions } from './fromSentence';
import type { GeneratedSentence, Requirements, Suggestion } from './generate';
import { activeMappings, type Mapping, type MappingSettings } from './swaps';

/** The orders suggestions can be shown in (the schema's: each is compared its own way, below). */
export type SortOrder = (typeof SORT_ORDER_IDS)[number];
/** The orders, as the choices list them (presets.json). */
export const sortOrders = (): readonly SortOrder[] => derived('pipeline.sortOrders', (c) => c.shared.presets.choices.sorts.map((s) => s.id));
/** The order suggestions are shown in until the user picks one (presets.json). */
export const defaultSort = (): SortOrder => catalog().shared.presets.sortOrders.default;

type Sortable = Pick<Suggestion, 'strength' | 'difficulty' | 'memorability'>;

/** Each key's comparison: the most memorable, the easiest to type, the strongest first. */
const BY: Record<SortOrder, (a: Sortable, b: Sortable) => number> = {
  memorability: (a, b) => b.memorability - a.memorability,
  difficulty: (a, b) => a.difficulty.score - b.difficulty.score,
  strength: (a, b) => b.strength - a.strength,
};

/** Sorted by the order's key, then its tie-breakers; what is still tied stays in the order it came (the sort is stable). */
export function sortSuggestions<T extends Sortable>(suggestions: readonly T[], order: SortOrder): T[] {
  // The keys that break an order's ties, in turn: presets.json's sortOrders.
  const keys = [order, ...catalog().shared.presets.sortOrders.then[order]].map((key) => BY[key]);
  return [...suggestions].sort((a, b) => keys.map((by) => by(a, b)).find((d) => d !== 0) ?? 0);
}

/** Everything that decides which passwords are made. */
export interface GenerationSettings {
  req: Requirements;
  /** The user's own sentence, typed or a drawn one edited; blank to use a drawn sentence. */
  sentence: string;
  /** How the sentence is fitted to the rules, drawn or the user's own. */
  sentenceOptions: SentenceOptions;
  mappingSettings: MappingSettings;
}

/**
 * The engine's inputs for these settings: the user's own sentence when there
 * is one, else `generated` (a drawn sentence to keep; null draws a new one).
 * `mappings` is the settings' active list; a caller that makes many batches
 * passes the one list it keeps, so the caches keyed on the list's identity
 * (the scorer's, the twist spellings) hold from batch to batch.
 */
export function inputsFor(settings: GenerationSettings, generated: GeneratedSentence | null = null, mappings: readonly Mapping[] = activeMappings(settings.mappingSettings)): GenerateInputs {
  return {
    req: settings.req,
    sentence: settings.sentence.trim() ? settings.sentence : generated,
    sentenceOptions: settings.sentenceOptions,
    mappings,
  };
}

/**
 * Suggestions as shown: difficulty scored for the typing mode the user
 * chose (the engine scores ten-finger), then put in the chosen order, so
 * "easiest first" follows the mode too.
 */
export function presentSuggestions<T extends Suggestion>(suggestions: readonly T[], typingMode: TypingMode, order: SortOrder): T[] {
  return sortSuggestions(
    suggestions.map((s) => ({ ...s, difficulty: difficultyIn(s.password, s.difficulty, typingMode) })),
    order,
  );
}
