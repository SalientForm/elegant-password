import { difficultyIn, type TypingMode } from './difficulty';
import { difficultyAlone, scoreCold } from './score';
import { rawBits, strengthBits } from './strength';

/** The readings shared by saved entries, the typing test and the public API. */
export function passwordScores(password: string, hint: string | undefined, mode: TypingMode) {
  const own = hint?.trim();
  const cold = own ? scoreCold(password, own) : undefined;
  const difficulty = difficultyIn(password, cold?.difficulty ?? difficultyAlone(password), mode);
  return { strength: strengthBits(password), raw: rawBits(password), difficulty, ...(cold ? { memorability: cold.memorability.score } : {}) };
}
