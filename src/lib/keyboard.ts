// The keyboard model used to score how quickly a string can be typed, built
// from the catalogue's layout (layouts/<id>/layout.json and typing.json):
// where each key sits, which finger presses it, and what each move costs.
//
// The scoring rewards what the brief asked for: keys close together and
// runs along the same row. It penalises long reaches, jumps between rows,
// hitting two different keys with the same finger, and pressing Shift.

import type { Catalog } from '../catalog/schema';
import { catalog, derived } from './catalog';

export type Finger = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8; // L pinky..R pinky, 8 = thumb

export interface Key {
  /** Base (unshifted) character for this key. */
  base: string;
  x: number;
  y: number; // the row, from the top: on us-qwerty 0 = number row, 1 = top letters, 2 = home, 3 = bottom, 4 = space
  finger: Finger;
}

type Press = { key: Key; shifted: boolean };

/** The thumb's finger: it takes the space bar. */
const THUMB: Finger = 8;

export const distance = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);

/** The layout's keys and what the typing model asks of each, built once for each catalogue. */
interface Board {
  /** Each character a key types, with the key and whether Shift is held. */
  presses: Map<string, Press>;
  /** The press a character with no key is charged as (layout.json's offModelPress). */
  offModel: Press;
  /** Each row's base characters and its stagger, for drawing. */
  rows: readonly { keys: readonly string[]; offset: number }[];
  /** The characters whose key a pinky stretches for (isPinkyStretch). */
  pinkyStretch: ReadonlySet<string>;
  /** The shifted characters out of reach of the hand holding Shift (isFarShift), and whether a character with no key is. */
  farShift: ReadonlySet<string>;
  offModelFarShift: boolean;
}

function buildBoard({ layout }: Catalog['layout']): Board {
  const presses = new Map<string, Press>([[layout.space.key, { key: { base: layout.space.key, x: layout.space.x, y: layout.space.y, finger: THUMB }, shifted: false }]]);
  layout.rows.forEach((row, y) => {
    const shifted = [...row.shifted];
    [...row.base].forEach((base, i) => {
      const key: Key = { base, x: row.offset + i, y, finger: layout.fingers.findIndex((keys) => keys.includes(base)) as Finger };
      presses.set(base, { key, shifted: false });
      presses.set(shifted[i]!, { key, shifted: true });
    });
  });
  const keyOf = (c: string) => presses.get(c)!.key;
  // A pinky stretches for a key it presses more than its reach from where it rests on the home row.
  const pinkyHome: Partial<Record<Finger, Key>> = { 0: keyOf(layout.pinkyHome.left), 7: keyOf(layout.pinkyHome.right) };
  const isStretch = (k: Key) => (k.finger === 0 || k.finger === 7) && distance(k, pinkyHome[k.finger]!) > layout.pinkyReach;
  // A shifted key more than one hand's reach from both Shift keys: the hand holding Shift cannot press it.
  const isFar = ({ key, shifted }: Press) => shifted && Math.min(...layout.shiftKeys.map((s) => distance(key, s))) > layout.oneHandShiftReach;
  const chars = [...presses];
  return {
    presses,
    offModel: presses.get(layout.offModelPress)!,
    rows: layout.rows.map((r) => ({ keys: [...r.base], offset: r.offset })),
    pinkyStretch: new Set(chars.filter(([, p]) => isStretch(p.key)).map(([c]) => c)),
    farShift: new Set(chars.filter(([, p]) => isFar(p)).map(([c]) => c)),
    offModelFarShift: isFar(presses.get(layout.offModelPress)!),
  };
}

/** The board last asked for, with its catalogue: keys are looked up in tight loops, nearly always on one catalogue. */
let last: { catalog: Catalog; board: Board } | undefined;

/** The installed catalogue's board. */
function board(): Board {
  const c = catalog();
  if (last?.catalog !== c) last = { catalog: c, board: derived('keyboard.board', (installed) => buildBoard(installed.layout)) };
  return last.board;
}

/** Keyboard rows for drawing, base characters only. */
export const keyboardRows = () => board().rows;

export const lookupKey = (char: string): Press | undefined => board().presses.get(char);

/**
 * A character the layout has no key for (é, £, a tab on us-qwerty) is
 * charged as the layout's off-model press, a shifted key far from home,
 * since it takes a dead key, AltGr or a compose sequence; scoring never
 * throws on text a user pastes.
 */
export const offModelPress = (): Press => board().offModel;

/** The press a character takes: its key, or the off-model press. */
export const pressFor = (char: string): Press => {
  const b = board();
  return b.presses.get(char) ?? b.offModel;
};

/**
 * True for a key the pinky has to stretch more than its reach (layout.json's
 * pinkyReach, 1.3 key widths on us-qwerty) from home for: the number row and
 * the far-right keys ("1 0 - = ] \\ `" and their Shift symbols). Keys next to
 * home, like "p [ ' /", are fine.
 */
export const isPinkyStretch = (char: string): boolean => board().pinkyStretch.has(char);

/**
 * True for a shifted character one hand cannot type alone: its key is
 * further than oneHandShiftReach (four keys on us-qwerty) from both Shift
 * keys ("T", "H", "%", "&"), so the hand holding Shift cannot reach it.
 * "Z", "Q", "!", "?" and ":" are in reach.
 */
export function isFarShift(char: string): boolean {
  const b = board();
  return b.presses.has(char) ? b.farShift.has(char) : b.offModelFarShift;
}

/** A character of a text as the typing model reads it: its press, and whether a pinky stretches for it or it is out of one hand's Shift reach. */
export interface CharPress extends Press {
  char: string;
  pinkyStretch: boolean;
  farShift: boolean;
}

/** Each character of a text as the typing model reads it, the board looked up once. */
export function pressesOf(text: string): CharPress[] {
  const b = board();
  return [...text].map((char) => {
    const press = b.presses.get(char);
    return press
      ? { ...press, char, pinkyStretch: b.pinkyStretch.has(char), farShift: b.farShift.has(char) }
      : { ...b.offModel, char, pinkyStretch: false, farShift: b.offModelFarShift };
  });
}

/** What each move costs (typing.json's cost): lower is faster. */
type Costs = Catalog['layout']['typing']['cost'];

const hand = (k: Key) => (k.finger <= 3 ? 'L' : k.finger <= 7 ? 'R' : 'T');

/**
 * A roll: the neighbouring key on the same row, typed by the same hand, like
 * each step of "asdf" or "ert". Includes the index finger's sideways step
 * ("fg", "rt"), which stays on the row and is quick.
 */
export function isRoll(a: Key, b: Key): boolean {
  return a !== b && a.y === b.y && Math.abs(a.x - b.x) === 1 && hand(a) === hand(b) && hand(a) !== 'T';
}

/** What each move costs on the installed layout. Read it once outside a loop and pass it to transitionCost. */
export const transitionCosts = (): Costs => catalog().layout.typing.cost;

/** Cost of moving from one key to the next. Lower is faster. */
export function transitionCost(a: Key, b: Key, cost: Costs = transitionCosts()): number {
  if (a.finger === THUMB || b.finger === THUMB) return cost.thumb;
  if (a === b) return cost.repeat;
  if (isRoll(a, b)) return cost.roll;
  return distance(a, b) * cost.distance + Math.abs(a.y - b.y) * cost.rowChange + (a.finger === b.finger ? cost.sameFinger : 0);
}

/**
 * The finger-to-finger moves in a run of keys (the thumb's are apart): how
 * many, how far between them, and how many stay on one row, roll to the
 * neighbouring key, or take one finger to another key.
 */
export function movesOf(keys: readonly Key[]) {
  let travel = 0;
  let moves = 0;
  let sameRow = 0;
  let sameFinger = 0;
  let rolls = 0;
  for (let i = 1; i < keys.length; i++) {
    const a = keys[i - 1]!;
    const b = keys[i]!;
    if (a.finger === THUMB || b.finger === THUMB) continue;
    travel += distance(a, b);
    moves++;
    if (a.y === b.y) sameRow++;
    if (isRoll(a, b)) rolls++;
    else if (a !== b && a.finger === b.finger) sameFinger++;
  }
  return { travel, moves, sameRow, sameFinger, rolls };
}

export interface TypingProfile {
  /** Mean cost per keystroke transition. Lower is faster. */
  averageCost: number;
  /** Mean travel distance between consecutive keys, in key widths. */
  averageDistance: number;
  /** Share of letter-to-letter transitions that stay on one row (0-1). */
  sameRowShare: number;
  shiftPresses: number;
  sameFingerPairs: number;
  /** Share of letter-to-letter moves that are rolls, like "as" or "df" (0-1). */
  rollShare: number;
  /** Times the case flips between letters (always 0 for generated passwords). */
  caseChanges: number;
  rowsUsed: number[];
}

export function typingProfile(text: string): TypingProfile {
  const { presses: onBoard, offModel } = board();
  const costs = transitionCosts();
  const presses = [...text].map((c) => onBoard.get(c) ?? offModel);
  const keys = presses.map((p) => p.key);
  const shiftPresses = presses.filter((p) => p.shifted).length;
  let cost = 0;
  for (let i = 1; i < keys.length; i++) cost += transitionCost(keys[i - 1]!, keys[i]!, costs);
  const { travel, moves, sameRow, sameFinger, rolls } = movesOf(keys);
  const upper = [...text.replace(/[^a-zA-Z]/g, '')].map((c) => c < 'a');
  return {
    averageCost: (cost + shiftPresses * costs.shift) / Math.max(1, presses.length - 1),
    averageDistance: moves ? travel / moves : 0,
    sameRowShare: moves ? sameRow / moves : 1,
    shiftPresses,
    sameFingerPairs: sameFinger,
    rollShare: moves ? rolls / moves : 0,
    caseChanges: upper.filter((u, i) => i > 0 && u !== upper[i - 1]).length,
    rowsUsed: [...new Set(presses.map((p) => p.key.y))].sort(),
  };
}

/** Mean transition cost inside a single word. Used to rank the word pools. */
export const wordCost = (word: string): number => typingProfile(word).averageCost;

/** A symbol: neither a letter nor a digit (in any script) nor white space. */
const isSymbolChar = (c: string) => !/[\p{L}\p{N}\s]/u.test(c);

/**
 * The characters on the layout's rows that pass `test`, as the keys sit,
 * left to right ("T G B Y H N U J I", not "B G H I J N T U Y"): the order
 * text names them in. Two characters of one key go in code point order.
 */
const inKeyboardOrder = (test: (c: string) => boolean): readonly string[] =>
  [...board().presses]
    .filter(([c, p]) => p.key.finger !== THUMB && test(c))
    .sort(([a, p], [b, q]) => p.key.x - q.key.x || (a < b ? -1 : 1))
    .map(([c]) => c);

/** Every symbol a pinky stretches for (isPinkyStretch), in keyboard order: for text that names them. */
export const pinkyStretchSymbols = (): readonly string[] => derived('keyboard.pinkyStretchSymbols', () => inKeyboardOrder((c) => isSymbolChar(c) && isPinkyStretch(c)));
/** Every shifted symbol out of one hand's reach (isFarShift), in keyboard order. */
export const farShiftSymbols = (): readonly string[] => derived('keyboard.farShiftSymbols', () => inKeyboardOrder((c) => isSymbolChar(c) && isFarShift(c)));
/** Every capital letter out of one hand's reach while holding Shift, in keyboard order. */
export const farShiftLetters = (): readonly string[] => derived('keyboard.farShiftLetters', () => inKeyboardOrder((c) => /\p{Lu}/u.test(c) && isFarShift(c)));

/**
 * The runs of letters along each row, from the top: the keys next to each
 * other whose base character is a letter of the language's alphabet
 * (on us-qwerty in English "qwertyuiop", "asdfghjkl", "zxcvbnm"). A walk
 * runs along one (strength.ts).
 */
export const letterRows = (): readonly string[] => derived('keyboard.letterRows', (c) => letterRuns(c, () => true));

/**
 * The same runs cut where the hands meet, the left hand's of every row
 * first: "qwert", "asdfg", "zxcvb", then "yuiop", "hjkl", "nm". A key roll
 * runs along one (grammar.ts's made-up nouns).
 */
export const rollRows = (): readonly string[] =>
  derived('keyboard.rollRows', (c) => (['L', 'R'] as const).flatMap((side) => letterRuns(c, (k) => hand(k) === side)));

/** The runs of keys next to each other along each row whose base is a letter of the alphabet and which pass `test`, top row first. */
function letterRuns(c: Catalog, test: (k: Key) => boolean): string[] {
  const alphabet = new Set(c.language.language.alphabet);
  const { presses } = board();
  const runs: string[] = [];
  for (const row of c.layout.layout.rows) {
    let run = '';
    for (const base of row.base) {
      const key = presses.get(base)!.key;
      if (alphabet.has(base) && test(key)) {
        run += base;
      } else if (run) {
        runs.push(run);
        run = '';
      }
    }
    if (run) runs.push(run);
  }
  return runs;
}
