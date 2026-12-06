// The one path from a user's settings to the passwords they are shown, for
// every front end. The web app and the CLI both build the engine's inputs
// with inputsFor, run them with runInputs (engine.ts), and order what
// comes back with presentSuggestions, so a change to any step reaches both
// or neither. src/boundaries.test.ts holds both front ends to it.

import { difficultyIn, type TypingMode } from './difficulty';
import type { GenerateInputs } from './engine';
import type { SentenceOptions } from './fromSentence';
import type { GeneratedSentence, Requirements, Suggestion } from './generate';
import { activeMappings, type MappingSettings } from './mappingSettings';
import { sortSuggestions, type SortOrder } from './sort';
import type { Mapping } from './twists';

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
