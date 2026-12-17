// Difficulty rubric: scores how hard a password is to type and carry in your
// head, from 0 (effortless) to 100 (hard).
//
// Each criterion measures one thing and lands on a level from 0 to 4 using
// fixed cut-points. A criterion's points are weight x level / MAX_LEVEL (4), and the
// weights add up to 100. Cut-points were calibrated on generated passwords
// so the default settings land in the easy-to-moderate range.
//
// The typing mode is the context the password is typed in: ten fingers on
// the home row (the standard rubric), two fingers hunting for keys, one hand
// while the other is busy, or as fast as possible. Each mode has
// its own weights, cut-points and typing-time model, so the same password
// scores differently in each; a score is a pure function of the password,
// its memory load and the mode.

import { bundled, catalog } from './catalog';
import { distance, isRoll, movesOf, pressesOf, pressFor, transitionCost, transitionCosts, type CharPress, type Key } from './keyboard';

// The typing modes' hints and the rubrics' words name the bundled layout's one-hand Shift reach: they are built when
// this module loads, before startup installs a catalogue, and come into the catalogue with the presets and scoring
// tables, built through `derived` (EP-M2.1 phase 5).
const BUNDLED_SHIFT_REACH = bundled().layout.layout.oneHandShiftReach;

export const LEVELS = ['Effortless', 'Easy', 'Moderate', 'Demanding', 'Hard'] as const;
export type Level = 0 | 1 | 2 | 3 | 4;
/** The top level, Hard: a criterion's points are weight x level / MAX_LEVEL. */
export const MAX_LEVEL = (LEVELS.length - 1) as Level;

export interface Criterion {
  id: keyof Measurements;
  name: string;
  measures: string;
  weight: number;
  /**
   * Level boundaries. Normally a value at or above cutPoints[i] reaches level
   * i + 1; when `higherIsEasier`, a value at or below it does.
   */
  cutPoints: readonly [number, number, number, number];
  higherIsEasier?: boolean;
  format: (value: number) => string;
}

const fixed = (digits: number, unit = '') => (v: number) => `${v.toFixed(digits)}${unit}`;
const percent = (v: number) => `${Math.round(v * 100)}%`;

export type TypingMode = 'two-finger' | 'ten-finger' | 'one-handed' | 'quick';

/** The typing modes: `id` is a mode's name in a configuration, `aliases` its other names ("minimal-quick", its label's). */
export const TYPING_MODES: readonly { id: TypingMode; aliases: readonly string[]; label: string; hint: string }[] = [
  {
    id: 'two-finger',
    aliases: [],
    label: 'Two-finger',
    hint: 'One finger of each hand looks for every key: length, travel and symbols count most; rolls and same-finger moves no longer matter.',
  },
  { id: 'ten-finger', aliases: [], label: 'Ten-finger', hint: 'Touch typing, both hands on the home row: the standard rubric.' },
  {
    id: 'one-handed',
    aliases: [],
    label: 'One-handed',
    hint: `One hand on the keyboard. That hand holds Shift too, so each capital or symbol counts, and one more than ${BUNDLED_SHIFT_REACH} keys from either Shift key counts most.`,
  },
  {
    id: 'quick',
    aliases: ['minimal-quick'],
    label: 'Minimal-quick',
    hint: 'As fast as possible: rolls along a row and staying on it (“dadsad”, “you;poop”) count most, and every row jump costs.',
  },
];
/** A mode's label; a score stored before modes existed was ten-finger. */
export const typingModeLabel = (mode: TypingMode = DEFAULT_TYPING_MODE) => TYPING_MODES.find((m) => m.id === mode)!.label;
export const TYPING_MODE_IDS: readonly TypingMode[] = TYPING_MODES.map((m) => m.id);
export const DEFAULT_TYPING_MODE: TypingMode = 'ten-finger';

/** What each criterion measures, how it reads, and its standard cut-points (ten-finger's). A mode's weights, and what it reads its own way, are in RUBRICS. */
const CRITERIA = {
  characters: { name: 'Size', measures: 'Total characters to type', format: fixed(0), cutPoints: [20, 32, 44, 56] },
  seconds: { name: 'Speed', measures: 'Estimated seconds for an average typist, from key travel and Shift', format: fixed(1, ' s'), cutPoints: [5, 8, 11, 15] },
  averageReach: { name: 'Reach', measures: 'Average distance between consecutive keys, in key widths', format: fixed(1), cutPoints: [2.6, 3.1, 3.6, 4.2] },
  rowJumpShare: { name: 'Row jumps', measures: 'Share of key-to-key moves that change keyboard row', format: percent, cutPoints: [0.5, 0.6, 0.7, 0.8] },
  rollShare: {
    name: 'Finger rolls',
    measures: 'Share of moves that roll to the neighbouring key on the same row, like a-s-d-f (more is easier)',
    higherIsEasier: true,
    format: percent,
    cutPoints: [0.3, 0.2, 0.12, 0.05],
  },
  sameFingerPer10: { name: 'Same finger', measures: 'One finger moving between rows (like e-d), per 10 keystrokes', format: fixed(1), cutPoints: [0.4, 0.8, 1.2, 1.8] },
  shiftAndCase: { name: 'Shift & case', measures: 'Shift presses plus twice the number of case flips', format: fixed(0), cutPoints: [2, 4, 6, 9] },
  farShifts: {
    name: 'One-hand Shift',
    measures: `Capitals and symbols more than ${BUNDLED_SHIFT_REACH} keys from both Shift keys, out of reach of the hand holding Shift`,
    format: fixed(0),
    cutPoints: [1, 2, 3, 4],
  },
  offLetterKeys: { name: 'Off-letter keys', measures: 'Digits and symbols, which pull the hands off the letters', format: fixed(0), cutPoints: [3, 6, 9, 12] },
  pinkyStretches: { name: 'Pinky stretches', measures: 'Keys more than one key from where a pinky rests', format: fixed(0), cutPoints: [1, 3, 6, 9] },
  chunks: {
    name: 'Memory load',
    measures: 'Things to remember: words, the number and each random swap (a deliberate swap comes with its word)',
    format: fixed(0),
    cutPoints: [6, 8, 10, 13],
  },
} satisfies Record<string, { name: string; measures: string; format: (value: number) => string; cutPoints: Criterion['cutPoints']; higherIsEasier?: boolean }>;

/** What `measure` reads off a password, one figure a criterion. */
export type Measurements = Record<keyof typeof CRITERIA, number>;

type Own = Partial<Pick<Criterion, 'cutPoints' | 'measures'>>;

const criterion = (id: keyof Measurements, weight: number, own: Own = {}): Criterion => {
  const { cutPoints, ...text } = CRITERIA[id];
  return { id, ...text, weight, cutPoints, ...own };
};

/** A mode's criteria in display order with their weights, which add up to 100, and where it reads one its own way (its own cut-points or words). */
const rubric = (weights: Partial<Measurements>, own: Partial<Record<keyof Measurements, Own>> = {}): Criterion[] =>
  (Object.keys(weights) as (keyof Measurements)[]).map((id) => criterion(id, weights[id]!, own[id]));

export const RUBRICS: Record<TypingMode, readonly Criterion[]> = {
  'two-finger': rubric(
    { characters: 25, seconds: 25, averageReach: 15, rowJumpShare: 5, shiftAndCase: 10, offLetterKeys: 15, chunks: 5 },
    {
      characters: { cutPoints: [20, 28, 36, 48] },
      seconds: { cutPoints: [8, 11, 14, 18], measures: 'Estimated seconds hunting for each key with one finger of each hand, from finger travel and Shift' },
      offLetterKeys: { cutPoints: [2, 4, 7, 10] },
    },
  ),
  'ten-finger': rubric({ characters: 15, seconds: 15, averageReach: 10, rowJumpShare: 10, rollShare: 10, sameFingerPer10: 10, shiftAndCase: 10, offLetterKeys: 10, pinkyStretches: 5, chunks: 5 }),
  'one-handed': rubric(
    { characters: 15, seconds: 10, averageReach: 15, rollShare: 5, shiftAndCase: 15, farShifts: 20, offLetterKeys: 15, chunks: 5 },
    {
      characters: { cutPoints: [16, 24, 32, 44] },
      seconds: { cutPoints: [7, 10, 13, 17], measures: 'Estimated seconds typing with one hand, from hand travel and Shift' },
      shiftAndCase: { cutPoints: [1, 2, 4, 6] },
      offLetterKeys: { cutPoints: [2, 4, 7, 10] },
    },
  ),
  quick: rubric(
    { characters: 10, seconds: 10, averageReach: 5, rowJumpShare: 25, rollShare: 25, sameFingerPer10: 10, shiftAndCase: 5, offLetterKeys: 5, pinkyStretches: 5 },
    { rowJumpShare: { cutPoints: [0.45, 0.55, 0.65, 0.75] } },
  ),
};

/** The standard rubric: ten-finger touch typing. */
export const RUBRIC: readonly Criterion[] = RUBRICS[DEFAULT_TYPING_MODE];

/** One criterion's result. Refers to the criterion by id so a score is plain data that can be stored. */
export interface CriterionScore {
  id: keyof Measurements;
  value: number;
  level: Level;
  points: number;
}

export const isCriterionId = (id: string): id is keyof Measurements => Object.hasOwn(CRITERIA, id);

/** The rubric entry a score refers to, in a mode. */
export function criterionOf(id: keyof Measurements, mode: TypingMode = DEFAULT_TYPING_MODE): Criterion {
  return RUBRICS[mode].find((c) => c.id === id) ?? criterion(id, 0, { cutPoints: [0, 0, 0, 0] });
}

export interface Difficulty {
  /** The typing mode scored for; absent on scores stored before modes existed, which were ten-finger. */
  mode?: TypingMode;
  score: number;
  level: Level;
  label: (typeof LEVELS)[number];
  criteria: CriterionScore[];
  measurements: Measurements;
}

/** The typing-time models, in seconds (typing.json's seconds): ten fingers, two fingers and one hand. */
export const timeModels = () => catalog().layout.typing.seconds;

/** Seconds to type the keys in turn with ten fingers, before any Shift: the base time per key plus each move's share of its cost. */
export function keySeconds(keys: readonly Key[]): number {
  const model = timeModels().tenFinger;
  const cost = transitionCosts();
  let seconds = keys.length * model.keystroke;
  for (let i = 1; i < keys.length; i++) seconds += transitionCost(keys[i - 1]!, keys[i]!, cost) * model.perCost;
  return seconds;
}

/** Seconds to type the presses in a mode, on that mode's time model. */
function secondsFor(presses: readonly CharPress[], mode: TypingMode): number {
  const models = timeModels();
  if (mode === 'two-finger' || mode === 'one-handed') {
    // Each hand travels from the last key it pressed (from its home key, F and J on us-qwerty, at the start); one hand alone takes every key.
    const one = mode === 'one-handed';
    const model = one ? models.oneHand : models.twoFinger;
    const home = catalog().layout.layout.homeKeys;
    const at = { L: pressFor(home.left).key, R: pressFor(home.right).key };
    let seconds = presses.length * model.keystroke;
    for (const { key, shifted, farShift } of presses) {
      if (shifted) seconds += one && farShift ? models.oneHand.farShift : model.shift;
      if (key.finger === 8) continue; // a thumb, or either finger, takes the space bar without moving off its keys
      const hand = one || key.finger <= 3 ? 'L' : 'R';
      seconds += (one && isRoll(at[hand], key) ? models.oneHand.rollTravel : distance(at[hand], key)) * model.perKey;
      at[hand] = key;
    }
    return seconds;
  }
  return keySeconds(presses.map((p) => p.key)) + presses.filter((p) => p.shifted).length * models.tenFinger.shift;
}

export function measure(password: string, chunks: number, mode: TypingMode = DEFAULT_TYPING_MODE): Measurements {
  const presses = pressesOf(password);
  const { travel, moves, sameRow, sameFinger, rolls } = movesOf(presses.map((p) => p.key));
  // A case flip: a letter whose case differs from the letter before it, whatever lies between them.
  const caseFlips = password.replace(/[^a-z]/gi, '').match(/[a-z](?=[A-Z])|[A-Z](?=[a-z])/g)?.length ?? 0;
  return {
    characters: presses.length,
    seconds: secondsFor(presses, mode),
    averageReach: moves ? travel / moves : 0,
    rowJumpShare: moves ? (moves - sameRow) / moves : 0,
    sameFingerPer10: presses.length ? (sameFinger * 10) / presses.length : 0,
    rollShare: moves ? rolls / moves : 0,
    shiftAndCase: presses.filter((p) => p.shifted).length + 2 * caseFlips,
    farShifts: presses.filter((p) => p.farShift).length,
    offLetterKeys: presses.filter((p) => /[^a-z ]/i.test(p.char)).length,
    pinkyStretches: presses.filter((p) => p.pinkyStretch).length,
    chunks,
  };
}

/** The level a value lands on: how many of the cut-points it has reached. */
export function levelFor(value: number, cutPoints: Criterion['cutPoints'], higherIsEasier = false): Level {
  return cutPoints.filter((cut) => (higherIsEasier ? value <= cut : value >= cut)).length as Level;
}

/** Each level spans this many points: 0-20, 21-40, 41-60, 61-80, 81-100. */
export const LEVEL_WIDTH = 20;

/** The totals a level covers: 0-20 for Effortless, 21-40 for Easy, up to 81-100 for Hard. */
export const levelRange = (level: Level) => ({ min: level === 0 ? 0 : level * LEVEL_WIDTH + 1, max: (level + 1) * LEVEL_WIDTH });

export function overallLevel(score: number): Level {
  return Math.min(MAX_LEVEL, Math.floor(score / (LEVEL_WIDTH + 0.0001))) as Level;
}

/** Score a password against a mode's rubric. `chunks` is how many pieces there are to remember. */
export function scoreDifficulty(password: string, chunks: number, mode: TypingMode = DEFAULT_TYPING_MODE): Difficulty {
  const measurements = measure(password, chunks, mode);
  const criteria = RUBRICS[mode].map((criterion) => {
    const value = measurements[criterion.id];
    const level = levelFor(value, criterion.cutPoints, criterion.higherIsEasier);
    return { id: criterion.id, value, level, points: (criterion.weight * level) / MAX_LEVEL };
  });
  const score = Math.round(criteria.reduce((sum, c) => sum + c.points, 0));
  const level = overallLevel(score);
  return { mode, score, level, label: LEVELS[level], criteria, measurements };
}

/**
 * The same password's difficulty in another typing mode. The memory load
 * carries over from the score given, so a password scored once (cold, from
 * its hint) can be shown in whichever mode is chosen without scoring again.
 */
export function difficultyIn(password: string, difficulty: Difficulty, mode: TypingMode): Difficulty {
  if ((difficulty.mode ?? DEFAULT_TYPING_MODE) === mode) return difficulty;
  return scoreDifficulty(password, difficulty.measurements.chunks, mode);
}
