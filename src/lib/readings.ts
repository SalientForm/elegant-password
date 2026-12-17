// A password's four scores and how they read wherever they are shown: the
// badge label, the figure, its colour band and the full sentence. The web
// app's badges and the CLI's table both print these, so they cannot
// disagree. With them, how the bits read: the time an attacker needs at a
// few speeds.

import { ZXCVBN_LABELS } from '../catalog/schema';
import { catalog, derived } from './catalog';
import { difficultyIn, typingModeLabel, type Difficulty, type TypingMode } from './difficulty';
import { bands, difficultyAlone, scoreCold } from './score';
import { formatNumber, plain } from './messages';
import { rawBits, strengthBits } from './strength';
import { lowerCase, wordList } from './text';
import type { ZxcvbnLabel, ZxcvbnReading } from './zxcvbnReading';

/** zxcvbn's four words, weakest first: the reading's crack time (zxcvbnBand) picks one. */
export { ZXCVBN_LABELS };
export const isZxcvbnLabel = (x: unknown): x is ZxcvbnLabel => (ZXCVBN_LABELS as readonly unknown[]).includes(x);

/** zxcvbn's four words in the app's colour bands (scoring.json): strong and good green, weak yellow, very weak red. */
export const zxcvbnBands = (): Readonly<Record<ZxcvbnLabel, Band>> => catalog().shared.scoring.zxcvbn.bands;

/** zxcvbn's word for a reading, as the app says it ("very weak"). */
export const zxcvbnWord = (label: ZxcvbnLabel): string => plain(`core.zxcvbn.word.${label.replace(' ', '-')}`);

/** One line for a reading: "zxcvbn: strong (centuries to crack)". The crack time is zxcvbn's own words, in English. */
export const zxcvbnLine = (r: Pick<ZxcvbnReading, 'label' | 'crackTime'>) => plain('core.zxcvbn.line', { word: zxcvbnWord(r.label), crackTime: r.crackTime });

/** The crack times each word covers (scoring.json), weakest first. */
export const zxcvbnLevels = (): Readonly<Record<ZxcvbnLabel, string>> =>
  derived('readings.zxcvbnLevels', (c) => Object.fromEntries(Object.entries(c.shared.scoring.zxcvbn.levels).map(([label, id]) => [label, plain(id)])) as Record<ZxcvbnLabel, string>);

/** The readings shared by saved entries, the typing test and the public API. */
export function passwordScores(password: string, hint: string | undefined, mode: TypingMode) {
  const own = hint?.trim();
  const cold = own ? scoreCold(password, own) : undefined;
  const difficulty = difficultyIn(password, cold?.difficulty ?? difficultyAlone(password), mode);
  return { strength: strengthBits(password), raw: rawBits(password), difficulty, ...(cold ? { memorability: cold.memorability.score } : {}) };
}

export type Band = 'high' | 'mid' | 'low';

/** Colour band for a memorability score: green above 75, yellow above 45, red below. */
export const memorabilityLevel = (score: number): Band => {
  const { green, yellow } = bands().memorability;
  return score > green ? 'high' : score > yellow ? 'mid' : 'low';
};

/** Colour band for strength in bits: green from 50 bits, yellow from 40, red below. Give it the figure as shown (rounded), so a badge reading 50 is never yellow. */
export const strengthLevel = (bits: number): Band => {
  const { green, yellow } = bands().strength;
  return bits >= green ? 'high' : bits >= yellow ? 'mid' : 'low';
};

/** Colour band for a difficulty level: effortless and easy green, moderate yellow, demanding and hard red. */
export const difficultyBand = (level: Difficulty['level']): Band => (level <= 1 ? 'high' : level === 2 ? 'mid' : 'low');

/** The word for each strength band, the colour said in words (scoring.json). */
export const strengthWords = (): Readonly<Record<Band, string>> =>
  derived('readings.strengthWords', (c) => Object.fromEntries(Object.entries(c.shared.scoring.strengthWords).map(([band, id]) => [band, plain(id)])) as Record<Band, string>);

/**
 * The word a strength reads: its band's, never a preset's. The presets are
 * targets for the bits, which assume an attacker who knows this tool;
 * Strength assumes one who does not, so it reads higher and the presets'
 * words would overstate it. Give it the figure as shown, as for the colour.
 */
export const strengthWord = (bits: number) => strengthWords()[strengthLevel(bits)];

export interface Reading {
  /** The badge's word: "Strength", "Raw", "Difficulty", "Memorability". */
  label: string;
  /** The figure as shown: "48", "184", "44", "71", or "n/a". */
  value: string;
  /** The colour band; null when there is nothing to colour (Raw, or no hint to compare with). */
  band: Band | null;
  /** The whole reading in a sentence, for a tooltip or a screen reader. */
  text: string;
}

export interface ScoreReadings {
  strength: Reading;
  raw: Reading;
  /** `band` is the level's (difficultyBand); `level` is kept for the label's five steps. */
  difficulty: Reading & { level: Difficulty['level'] };
  memorability: Reading;
}

// A figure the core defines reads the same in every front end's text: "six
// key widths", "100 billion guesses", "a, b and c".

/** A count as it reads in a sentence: a word up to the language's last number word, twelve ("three", "six"), figures above ("65"). */
export const numberWord = (n: number) => catalog().language.language.numberWords[n] ?? formatNumber(n);

/** The language's words for large figures, largest first (language.json). */
const scales = () => catalog().language.language.scales;

/** A large figure in words: "10", "100,000", "100 billion". */
export function largeNumber(n: number): string {
  const scale = scales().find(({ size }) => n >= size);
  return scale ? plain('core.number.scaled', { n: n / scale.size, scale: scale.word }) : formatNumber(n);
}

/** Items joined as in a sentence: "a", "a and b", "a, b and c". */
export const andList = (items: readonly string[]) => wordList(items, 'and');

/** Each badge's word: "Strength", "Raw", "Difficulty", "Memorability". */
export const readingLabel = (reading: keyof ScoreReadings): string => plain(`core.reading.${reading}.label`);

/** The badges in the order they are shown. */
export const READING_ORDER = ['strength', 'raw', 'difficulty', 'memorability'] as const satisfies readonly (keyof ScoreReadings)[];

/** The four readings for a password's scores. `memorability` is undefined when there is no hint to compare with. */
export function scoreReadings({
  strength,
  raw,
  difficulty,
  memorability,
}: {
  strength: number;
  raw: number;
  difficulty: Pick<Difficulty, 'score' | 'level' | 'label' | 'mode'>;
  memorability?: number;
}): ScoreReadings {
  const shown = Math.round(strength);
  return {
    strength: {
      label: readingLabel('strength'),
      value: String(shown),
      band: strengthLevel(shown),
      text: plain('core.reading.strength.text', { bits: shown, word: strengthWord(shown) }),
    },
    raw: {
      label: readingLabel('raw'),
      value: String(Math.round(raw)),
      band: null,
      text: plain('core.reading.raw.text', { bits: Math.round(raw) }),
    },
    difficulty: {
      label: readingLabel('difficulty'),
      value: String(difficulty.score),
      band: difficultyBand(difficulty.level),
      level: difficulty.level,
      text: plain('core.reading.difficulty.text', { score: difficulty.score, level: lowerCase(difficulty.label), mode: lowerCase(typingModeLabel(difficulty.mode)) }),
    },
    memorability: {
      label: readingLabel('memorability'),
      value: memorability === undefined ? 'n/a' : String(memorability),
      band: memorability === undefined ? null : memorabilityLevel(memorability),
      text:
        memorability === undefined ? plain('core.reading.memorability.noHint') : plain('core.reading.memorability.text', { score: memorability }),
    },
  };
}

/** The attackers a time to crack is worked out for (scoring.json). */
export const attackScenarios = (): readonly { scenario: string; guessesPerSecond: number }[] =>
  derived('readings.attackScenarios', (c) => c.shared.scoring.attackScenarios.map((a) => ({ scenario: plain(a.scenario), guessesPerSecond: a.guessesPerSecond })));

/** Average time to guess, i.e. half the space, at a few attacker speeds. */
export function crackEstimates(bits: number): { scenario: string; guessesPerSecond: number; seconds: number }[] {
  const guesses = 2 ** (bits - 1);
  return attackScenarios().map((s) => ({ ...s, seconds: guesses / s.guessesPerSecond }));
}

const UNITS = Object.entries({ year: 365.25 * 24 * 3600, day: 24 * 3600, hour: 3600, minute: 60, second: 1 });

export function formatDuration(seconds: number): string {
  if (seconds < 1) return plain('core.duration.instantly');
  const [unit, size] = UNITS.find(([, s]) => seconds >= s)!;
  const n = seconds / size;
  // Years from the smallest large figure up (a million) read in its words: "3 billion years".
  const scale = unit === 'year' ? scales().find((s) => n >= s.size) : undefined;
  if (scale) {
    const v = n / scale.size;
    return plain('core.duration.scaledYears', { n: v >= 1000 ? v.toExponential(1) : Math.round(v), scale: scale.word });
  }
  const rounded = n < 10 ? Math.round(n * 10) / 10 : Math.round(n);
  return plain(`core.duration.${unit}`, { n: rounded });
}
