// A QWERTY model used to score how quickly a string can be typed.
//
// The scoring rewards what the brief asked for: keys close together and
// runs along the same row. It penalises long reaches, jumps between rows,
// hitting two different keys with the same finger, and pressing Shift.

export type Finger = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8; // L pinky..R pinky, 8 = thumb

export interface Key {
  /** Base (unshifted) character for this key. */
  base: string;
  x: number;
  y: number; // 0 = number row, 1 = top letters, 2 = home, 3 = bottom, 4 = space
  finger: Finger;
}

type Press = { key: Key; shifted: boolean };

// Offsets follow a standard staggered board: Tab is 1.5u, Caps 1.75u, Shift 2.25u.
const ROWS = [
  { base: '`1234567890-=', shifted: '~!@#$%^&*()_+', offset: 0 },
  { base: 'qwertyuiop[]\\', shifted: 'QWERTYUIOP{}|', offset: 1.5 },
  { base: "asdfghjkl;'", shifted: 'ASDFGHJKL:"', offset: 1.75 },
  { base: 'zxcvbnm,./', shifted: 'ZXCVBNM<>?', offset: 2.25 },
];

/** The keys each finger presses, by Finger: left pinky to right pinky, then the thumb. */
const FINGERS = ['`1qaz', '2wsx', '3edc', '45rtfgvb', '67yuhjnm', '8ik,', '9ol.', "0-=p[]\\;'/", ' '];

const KEYS = new Map<string, Press>([[' ', { key: { base: ' ', x: 6.5, y: 4, finger: 8 }, shifted: false }]]);
ROWS.forEach((row, y) =>
  [...row.base].forEach((base, i) => {
    const key: Key = { base, x: row.offset + i, y, finger: FINGERS.findIndex((keys) => keys.includes(base)) as Finger };
    KEYS.set(base, { key, shifted: false });
    KEYS.set(row.shifted[i]!, { key, shifted: true });
  }),
);

/** Keyboard rows for drawing, base characters only. */
export const KEYBOARD_ROWS: readonly { keys: readonly string[]; offset: number }[] = ROWS.map((r) => ({ keys: [...r.base], offset: r.offset }));

export const lookupKey = (char: string): Press | undefined => KEYS.get(char);

/**
 * A character the US layout has no key for (é, £, a tab) is charged as a
 * shifted press of the key furthest from home, since it takes a dead key,
 * AltGr or a compose sequence; scoring never throws on text a user pastes.
 */
export const OFF_MODEL_PRESS: Press = { key: KEYS.get('`')!.key, shifted: true };
export const pressFor = (char: string): Press => KEYS.get(char) ?? OFF_MODEL_PRESS;

export const distance = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);

// Where each pinky rests on the home row.
const PINKY_HOME = { 0: lookupKey('a')!.key, 7: lookupKey(';')!.key } as const;

/** Furthest a pinky may reach from home, in key widths, before it counts as a stretch. */
export const PINKY_REACH = 1.3;

/**
 * True for a key the pinky has to stretch more than one key away from home
 * to reach: the number row and the far-right keys ("1 0 - = ] \\ `" and their
 * Shift symbols). Keys next to home, like "p [ ' /", are fine.
 */
export function isPinkyStretch(char: string): boolean {
  const k = lookupKey(char)?.key;
  return !!k && (k.finger === 0 || k.finger === 7) && distance(k, PINKY_HOME[k.finger]) > PINKY_REACH;
}

// Where a pinky holds each Shift key: the part of the key next to "z" and next to "/".
const SHIFT_KEYS = [
  { x: 1.25, y: 3 },
  { x: 12.25, y: 3 },
];

/** Furthest a key may be from a Shift key, in key widths, for one hand to hold Shift and press it. */
export const ONE_HAND_SHIFT_REACH = 4;

/**
 * True for a shifted character one hand cannot type alone: its key is more
 * than four keys from both Shift keys ("T", "H", "%", "&"), so the hand
 * holding Shift cannot reach it. "Z", "Q", "!", "?" and ":" are in reach.
 */
export function isFarShift(char: string): boolean {
  const { key, shifted } = pressFor(char);
  return shifted && Math.min(...SHIFT_KEYS.map((s) => distance(key, s))) > ONE_HAND_SHIFT_REACH;
}

export const COST = {
  roll: 0.2, // neighbouring key on the same row and hand, e.g. "as", "df", "fg"
  repeat: 0.4, // same key twice, e.g. "ll"
  distance: 0.5, // per key-width of travel
  rowChange: 1.0, // per row crossed
  sameFinger: 2.0, // one finger moving between rows, e.g. "ed"
  thumb: 0.5, // space is hit by the thumb, independent of the fingers
  shift: 1.0, // extra cost for a shifted character
} as const;

const hand = (k: Key) => (k.finger <= 3 ? 'L' : k.finger <= 7 ? 'R' : 'T');

/**
 * A roll: the neighbouring key on the same row, typed by the same hand, like
 * each step of "asdf" or "ert". Includes the index finger's sideways step
 * ("fg", "rt"), which stays on the row and is quick.
 */
export function isRoll(a: Key, b: Key): boolean {
  return a !== b && a.y === b.y && Math.abs(a.x - b.x) === 1 && hand(a) === hand(b) && hand(a) !== 'T';
}

/** Cost of moving from one key to the next. Lower is faster. */
export function transitionCost(a: Key, b: Key): number {
  if (a.finger === 8 || b.finger === 8) return COST.thumb;
  if (a === b) return COST.repeat;
  if (isRoll(a, b)) return COST.roll;
  return distance(a, b) * COST.distance + Math.abs(a.y - b.y) * COST.rowChange + (a.finger === b.finger ? COST.sameFinger : 0);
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
    if (a.finger === 8 || b.finger === 8) continue;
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
  const presses = [...text].map(pressFor);
  const keys = presses.map((p) => p.key);
  const shiftPresses = presses.filter((p) => p.shifted).length;
  let cost = 0;
  for (let i = 1; i < keys.length; i++) cost += transitionCost(keys[i - 1]!, keys[i]!);
  const { travel, moves, sameRow, sameFinger, rolls } = movesOf(keys);
  const upper = [...text.replace(/[^a-zA-Z]/g, '')].map((c) => c < 'a');
  return {
    averageCost: (cost + shiftPresses * COST.shift) / Math.max(1, presses.length - 1),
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

/** The printable characters that pass `test`, as the keys sit on the keyboard, left to right ("T G B Y H N U J I", not "B G H I J N T U Y"): the order text names them in. */
const printable = (test: (c: string) => boolean): readonly string[] =>
  Array.from({ length: 94 }, (_, i) => String.fromCharCode(33 + i))
    .filter(test)
    .sort((a, b) => pressFor(a).key.x - pressFor(b).key.x);
const isSymbolChar = (c: string) => /[^A-Za-z0-9]/.test(c);
/** Every printable symbol a pinky stretches for (isPinkyStretch), in keyboard order: for text that names them. */
export const PINKY_STRETCH_SYMBOLS = printable((c) => isSymbolChar(c) && isPinkyStretch(c));
/** Every shifted symbol out of one hand's reach (isFarShift), in keyboard order. */
export const FAR_SHIFT_SYMBOLS = printable((c) => isSymbolChar(c) && isFarShift(c));
/** Every capital letter out of one hand's reach while holding Shift, in keyboard order. */
export const FAR_SHIFT_LETTERS = printable((c) => /[A-Z]/.test(c) && isFarShift(c));
