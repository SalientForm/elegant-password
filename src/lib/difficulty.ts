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

import { CRITERION_IDS, TYPING_MODE_IDS as MODE_IDS } from '../catalog/schema';
import { catalog, derived, type Catalog } from './catalog';
import { distance, isRoll, movesOf, pressesOf, pressFor, transitionCost, transitionCosts, type CharPress, type Key } from './keyboard';
import { plain } from './messages';

/** The difficulty levels' names, easiest first (scoring.json): Effortless, Easy, Moderate, Demanding, Hard. */
export const levels = (): readonly string[] => derived('difficulty.levels', (c) => c.shared.scoring.levels.map((l) => plain(l)));
export type Level = 0 | 1 | 2 | 3 | 4;
/** The top level, Hard: a criterion's points are weight x level / MAX_LEVEL. The schema holds the levels to five. */
export const MAX_LEVEL: Level = 4;

/** A criterion's id: one figure `measure` reads off a password. */
export type CriterionId = (typeof CRITERION_IDS)[number];

export interface Criterion {
  id: CriterionId;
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

/** How a criterion's value reads, as scoring.json says: a percentage, or so many digits after the point and a unit. */
const formatOf = (format: 'percent' | { readonly digits: number; readonly unit?: string }): ((value: number) => string) =>
  format === 'percent' ? (v) => `${Math.round(v * 100)}%` : (v) => `${v.toFixed(format.digits)}${format.unit ?? ''}`;

/** The typing modes the code knows: each is typed its own way below. */
export type TypingMode = (typeof MODE_IDS)[number];

export interface TypingModeChoice {
  /** Its name in a configuration. */
  id: TypingMode;
  /** Other names it is taken by ("minimal-quick", its label's). */
  aliases: readonly string[];
  label: string;
  hint: string;
}

/** The typing modes, in the order they are shown (presets.json), each hint with the layout's figures in. */
export const typingModes = (): readonly TypingModeChoice[] =>
  derived('difficulty.typingModes', (c) => c.shared.presets.typingModes.map((m) => ({ ...m, label: plain(m.label), hint: plain(m.hint, { oneHandShiftReach: c.layout.layout.oneHandShiftReach }) })));
/** A mode's label; a score stored before modes existed was ten-finger. */
export const typingModeLabel = (mode: TypingMode = defaultTypingMode()) => typingModes().find((m) => m.id === mode)!.label;
/** The typing modes' ids, in the order they are shown. */
export const typingModeIds = (): readonly TypingMode[] => derived('difficulty.typingModeIds', () => typingModes().map((m) => m.id));
/** The mode a score is for when none is named (presets.json). */
export const defaultTypingMode = (): TypingMode => catalog().shared.presets.defaultTypingMode;

/** What `measure` reads off a password, one figure a criterion. */
export type Measurements = Record<CriterionId, number>;

/** A criterion in a mode: its weight, and its standard words and cut-points (ten-finger's) with what the mode reads its own way. */
function criterion(c: Catalog, id: CriterionId, weight: number, own: Catalog['shared']['scoring']['rubrics'][TypingMode]['own'][CriterionId] = {}): Criterion {
  const { name, measures, higherIsEasier, format, cutPoints } = c.shared.scoring.criteria[id];
  const reach = { oneHandShiftReach: c.layout.layout.oneHandShiftReach };
  return {
    id,
    name: plain(name),
    measures: plain(own.measures ?? measures, reach),
    ...(higherIsEasier === undefined ? {} : { higherIsEasier }),
    format: formatOf(format),
    weight,
    // A copy: the catalogue's arrays are frozen, and V8 filters a frozen array on its slow path (levelFor runs per criterion per score).
    cutPoints: [...(own.cutPoints ?? cutPoints)] as unknown as Criterion['cutPoints'],
  };
}

/** Each mode's criteria in display order with their weights, which add up to 100, and where it reads one its own way (scoring.json's rubrics). */
export const rubrics = (): Readonly<Record<TypingMode, readonly Criterion[]>> =>
  derived('difficulty.rubrics', (c) =>
    Object.fromEntries(
      Object.entries(c.shared.scoring.rubrics).map(([mode, r]) => [mode, Object.entries(r.weights).map(([id, weight]) => criterion(c, id as CriterionId, weight!, r.own[id as CriterionId]))]),
    ) as unknown as Record<TypingMode, readonly Criterion[]>,
  );

/** The standard rubric: the default mode's, ten-finger touch typing. */
export const rubric = (): readonly Criterion[] => rubrics()[defaultTypingMode()];

/** One criterion's result. Refers to the criterion by id so a score is plain data that can be stored. */
export interface CriterionScore {
  id: keyof Measurements;
  value: number;
  level: Level;
  points: number;
}

export const isCriterionId = (id: string): id is CriterionId => (CRITERION_IDS as readonly string[]).includes(id);

/** The rubric entry a score refers to, in a mode. */
export function criterionOf(id: CriterionId, mode: TypingMode = defaultTypingMode()): Criterion {
  return rubrics()[mode].find((c) => c.id === id) ?? criterion(catalog(), id, 0, { cutPoints: [0, 0, 0, 0] });
}

export interface Difficulty {
  /** The typing mode scored for; absent on scores stored before modes existed, which were ten-finger. */
  mode?: TypingMode;
  score: number;
  level: Level;
  /** The level's name: Effortless to Hard. */
  label: string;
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

export function measure(password: string, chunks: number, mode: TypingMode = defaultTypingMode()): Measurements {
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

/** The points each level spans (scoring.json): 0-20, 21-40, 41-60, 61-80, 81-100. */
export const levelWidth = () => catalog().shared.scoring.levelWidth;

/** The totals a level covers: 0-20 for Effortless, 21-40 for Easy, up to 81-100 for Hard. */
export const levelRange = (level: Level) => {
  const width = levelWidth();
  return { min: level === 0 ? 0 : level * width + 1, max: (level + 1) * width };
};

export function overallLevel(score: number): Level {
  return Math.min(MAX_LEVEL, Math.floor(score / (levelWidth() + 0.0001))) as Level;
}

/** Score a password against a mode's rubric. `chunks` is how many pieces there are to remember. */
export function scoreDifficulty(password: string, chunks: number, mode: TypingMode = defaultTypingMode()): Difficulty {
  const measurements = measure(password, chunks, mode);
  const criteria = rubrics()[mode].map((criterion) => {
    const value = measurements[criterion.id];
    const level = levelFor(value, criterion.cutPoints, criterion.higherIsEasier);
    return { id: criterion.id, value, level, points: (criterion.weight * level) / MAX_LEVEL };
  });
  const score = Math.round(criteria.reduce((sum, c) => sum + c.points, 0));
  const level = overallLevel(score);
  return { mode, score, level, label: levels()[level]!, criteria, measurements };
}

/**
 * The same password's difficulty in another typing mode. The memory load
 * carries over from the score given, so a password scored once (cold, from
 * its hint) can be shown in whichever mode is chosen without scoring again.
 */
export function difficultyIn(password: string, difficulty: Difficulty, mode: TypingMode): Difficulty {
  if ((difficulty.mode ?? defaultTypingMode()) === mode) return difficulty;
  return scoreDifficulty(password, difficulty.measurements.chunks, mode);
}
