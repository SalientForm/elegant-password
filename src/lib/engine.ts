// The generation engine as one pure function of plain inputs, so it runs the
// same in the page, in the CLI and in a test: the same inputs always mean the
// same thing, and the result is plain data that can be stored and restored.

import { limits } from './catalog';
import { defaultSentenceOptions, fitDrawn, fromSentence, type SentenceOptions } from './fromSentence';
import {
  couldBeDrawn,
  drawSentence,
  fittedShortfallWarning,
  keptDraw,
  NEAREST_WARNING,
  RequirementsError,
  shortfallWarning,
  type FitWork,
  type GenerateOptions,
  type GenerateResult,
  type GeneratedSentence,
  type Plan,
  type Requirements,
  type Suggestion,
} from './generate';
import { cryptoRandom, type RandomSource } from './random';
import { type Mapping, mappingKey } from './swaps';

export interface DrawnSentenceOptions extends GenerateOptions {
  /** The sentence to build the batch from. A new one is drawn only when there is none. */
  sentence?: GeneratedSentence;
  /** How the sentence is fitted to the rules: the same options as the user's own sentence. */
  sentenceOptions?: SentenceOptions;
}

/** The target warning for fitted passwords: when no card reaches the target (each card below it is marked). */
function fittedShortfall(suggestions: readonly Suggestion[], req: Requirements, cause: Parameters<typeof fittedShortfallWarning>[2]): string[] {
  const best = Math.max(...suggestions.map((s) => s.bits));
  return best < req.targetBits ? [fittedShortfallWarning(best, req, cause)] : [];
}

/**
 * Passwords from a drawn sentence: the one passed in (kept from batch to
 * batch until the user draws another), or a new draw. Every sentence is
 * fitted (fromSentence.ts's fitDrawn) with the fitting options, the same
 * engine as the user's own sentence.
 */
export function generate(req: Requirements, options: DrawnSentenceOptions = {}): GenerateResult {
  const { rng = cryptoRandom, sentence: kept, sentenceOptions = defaultSentenceOptions() } = options;
  if (kept && !couldBeDrawn(kept.slots, kept.words)) {
    throw new RequirementsError('The kept sentence is not one this tool makes: its shape, or a word in it, is not from the tool\'s lists. Generate a new sentence with the button beside it.');
  }
  for (let i = 1; ; i++) {
    const draw = kept ? keptDraw(kept, req) : drawSentence(req, rng);
    try {
      const fitted = fitDrawn(draw.sentence, req, sentenceOptions, options);
      const planShort = draw.plan && !draw.plan.meetsTarget && !draw.nearest;
      const fittedShort = planShort ? [] : fittedShortfall(fitted.suggestions, req, draw.nearest ? 'nearest' : 'fitting');
      // The plan reached the target and fitting took every card below it: another sentence, a few times at most.
      if (!kept && !planShort && !draw.nearest && fittedShort.length && i < limits().maxTargetDraws) continue;
      const warnings = [
        ...(draw.nearest ? [NEAREST_WARNING] : []),
        ...(planShort ? [shortfallWarning(draw.plan!.bits, req)] : fittedShort),
        ...fitted.warnings,
      ];
      return { ...(draw.plan ? { plan: draw.plan } : {}), separators: fitted.separators, suggestions: fitted.suggestions, warnings, sentence: draw.sentence, words: fitted.words };
    } catch (e) {
      if (kept || !(e instanceof RequirementsError) || i >= limits().maxSentenceDraws) throw e;
    }
  }
}

/** Where the sentence came from: drawn by the tool, or the user's own (typed, or a drawn one edited). */
export type SentenceKind = 'drawn' | 'own';
export const SENTENCE_KINDS: readonly SentenceKind[] = ['drawn', 'own'];

export interface GenerateInputs {
  req: Requirements;
  /** How the sentence is fitted to the rules: for every sentence, drawn or the user's own. */
  sentenceOptions: SentenceOptions;
  mappings: readonly Mapping[];
  /** null: draw one. A drawn sentence: keep it. A string: the user's own. */
  sentence: GeneratedSentence | string | null;
}

export type Outcome =
  | {
      ok: true;
      source: SentenceKind;
      /** The separators each password's was drawn from (one when there was no draw); each suggestion names its own. */
      separators: string[];
      suggestions: Suggestion[];
      warnings: string[];
      /** The plan the sentence was drawn from, for the strength panel (a drawn sentence whose shape still fits the rules). */
      plan?: Plan;
      /** The drawn sentence every suggestion was built from (a drawn sentence only). */
      generated?: GeneratedSentence;
      /**
       * The batch's sentence as fitting typed it, after its leading number and
       * made-up nouns, for every sentence: a swap whose letters are in none of
       * these words cannot apply to it. Always set by the engine; absent only in
       * an outcome a session saved before it existed.
       */
      typedWords?: string[];
    }
  | {
      ok: false;
      error: string;
      /** True for a bug rather than a requirements problem. */
      unexpected?: boolean;
    };

/**
 * Run the generator for these inputs. Never throws: problems come back as
 * an outcome. Passwords are drawn from cryptoRandom; `rng` is for a run
 * that only asks whether these inputs make passwords and must answer the
 * same each time (fitFixes), never for a password that is shown, and
 * `work` is that caller's allowance of fitting work for all its runs.
 */
export function runInputs(inputs: GenerateInputs, rng?: RandomSource, work?: FitWork): Outcome {
  try {
    const { req, sentenceOptions, mappings, sentence } = inputs;
    if (typeof sentence === 'string') {
      const r = fromSentence(sentence, req, sentenceOptions, { mappings, rng, work });
      // The same target warning as a drawn sentence's.
      return { ok: true, source: 'own', separators: r.separators, suggestions: r.suggestions, warnings: [...fittedShortfall(r.suggestions, req, 'own'), ...r.warnings], typedWords: r.words };
    }
    const r = generate(req, { mappings, sentence: sentence ?? undefined, sentenceOptions, rng, work });
    return { ok: true, source: 'drawn', separators: r.separators, suggestions: r.suggestions, warnings: r.warnings, ...(r.plan ? { plan: r.plan } : {}), generated: r.sentence, typedWords: r.words };
  } catch (e) {
    if (e instanceof RequirementsError) return { ok: false, error: e.message };
    return { ok: false, error: e instanceof Error ? e.message : String(e), unexpected: true };
  }
}

/** A stable key for everything that changes the result: the sentence, the rules, the fitting options and the swaps. */
export function inputsKey(inputs: GenerateInputs): string {
  const req = Object.fromEntries(Object.entries(inputs.req).sort(([a], [b]) => a.localeCompare(b)));
  const mappings = inputs.mappings.map(mappingKey);
  return JSON.stringify({ req, mappings, sentence: inputs.sentence, sentenceOptions: inputs.sentenceOptions });
}
