// The current passwords survive a reload. They and the sentence they may
// have come from are secrets, so they live in sessionStorage: kept through
// a refresh, gone when the tab closes. The stored outcome carries the key
// of the inputs that made it, so on reload the app shows it again instead
// of rolling fresh passwords. A batch under way is marked beside it, so a
// tab that stopped while making one does not make it again on its own.

import { SENTENCE_KINDS, type Outcome, type SentenceKind } from '../lib/engine';
import type { GeneratedSentence, Suggestion } from '../lib/generate';
import { isCriterionId, levels, rubrics, typingModeIds, type TypingMode } from '../lib/difficulty';
import { couldBeDrawn, roleLabels } from '../lib/generate';
import { grammar } from '../lib/grammar';
import { isMappingKind } from '../lib/swaps';
import { derived } from '../lib/catalog';
import { isBoolean, isFiniteNumber, isRecord, isStoredHint, isStoredPassword, isString, keyOf, listOf, optional, readJson, removeKey, shape, writeJson, type Guard, type KeyValueStore } from './storage';

export const SESSION_KEY = 'elegant-passwords:session:v1';

export interface StoredSession {
  /** inputsKey() of the inputs the outcome was made from. */
  key: string;
  /** How many times "Refresh" had been pressed for these inputs. */
  round: number;
  outcome: Outcome | null;
  /** The generated sentence, kept until the user generates a new one. */
  generated?: GeneratedSentence;
  /** The sentence box's text when it is the user's own: typed, or the generated one edited. */
  edited?: string;
}

const isStringArray = listOf(isString) as (x: unknown) => x is string[];
const isLevel: Guard = (x) => isFiniteNumber(x) && Number.isInteger(x) && x >= 0 && x < levels().length;
/** A count Refresh adds one to: a whole number, and not so large that one more is the same number. */
const isRound = (x: unknown): x is number => Number.isSafeInteger(x) && (x as number) >= 0;

/** A swap as the card's "Why?" reads it: its word, its mapping (from, to, a known kind) and the text before and after. */
const isTwist = shape(['before', 'after'], ['wordIndex'], { mapping: shape(['from', 'to'], [], { kind: isMappingKind }) });

/** Every criterion some mode scores: what a card's measurements hold, as a card shown in another typing mode is scored again from them. */
const criterionIds = () => derived('sessionStore.criterionIds', () => [...new Set(Object.values(rubrics()).flatMap((rubric) => rubric.map((c) => c.id)))]);

/** The difficulty fields the badges and the rubric table read: every criterion and every measurement a finite number. */
const isDifficulty = shape(['label'], ['score'], {
  level: isLevel,
  mode: optional((m) => typingModeIds().includes(m as TypingMode)), // a mode the core does not know has no rubric to show
  criteria: listOf(shape([], ['value', 'points'], { id: (id) => isString(id) && isCriterionId(id), level: isLevel })),
  measurements: (m) => shape([], criterionIds())(m),
});

/** The typing profile fields a card reads; a tampered or outdated record falls back instead of crashing a render. */
const isTyping = shape([], ['shiftPresses', 'caseChanges', 'sameRowShare', 'averageDistance', 'sameFingerPairs'], { rowsUsed: listOf(isFiniteNumber) });

/**
 * Every field a card reads, nested ones included, so a tampered or outdated
 * record is turned away here rather than crashing a render when "Why?" is
 * opened.
 */
export const isSuggestion = shape(['separator'], ['twistBits', 'twistOptions', 'separatorOptions', 'separatorBits', 'bits', 'strength', 'raw', 'memorability'], {
  password: isStoredPassword,
  hint: isStoredHint,
  words: listOf(shape(['text', 'original'], [], { slot: (x) => keyOf(roleLabels())(x) })),
  steps: isStringArray,
  twists: listOf(isTwist),
  typing: isTyping,
  difficulty: isDifficulty,
  checks: listOf(shape(['rule', 'how'], [], { met: isBoolean })),
}) as (x: unknown) => x is Suggestion;

/**
 * A made-up sentence record's shape: all the outcome's own copy needs, as
 * nothing reads that copy back after a load. The kept sentence is also
 * checked against the word lists (parseSession).
 */
export const isGeneratedSentence = (x: unknown): x is GeneratedSentence =>
  isRecord(x) &&
  isStringArray(x.slots) &&
  x.slots.every((slot) => Object.hasOwn(grammar().slotLabels, slot)) &&
  isStringArray(x.words) &&
  x.words.length > 0 &&
  x.words.length === x.slots.length;

/** The plan as the bits panel reads it: every figure it formats a number, and what it only tests a yes or a no. */
const isPlan = shape([], ['bits', 'lengthPenaltyBits', 'maxLength'], {
  meetsTarget: isBoolean,
  easeSwaps: optional(isBoolean),
  shortest: optional(isBoolean),
  breakdown: listOf(shape(['label'], ['poolSize', 'bits'])),
});

/** A batch that made passwords: all the page reads of it. The engine never returns one with no passwords, which the page would draw as nothing at all. */
const isBatch = shape([], [], {
  source: (s) => SENTENCE_KINDS.includes(s as SentenceKind),
  separators: isStringArray,
  suggestions: (list) => listOf(isSuggestion)(list) && (list as unknown[]).length > 0,
  warnings: isStringArray,
  generated: optional(isGeneratedSentence),
  typedWords: optional(isStringArray),
  plan: optional(isPlan),
});

export function isOutcome(x: unknown): x is Outcome {
  if (!isRecord(x)) return false;
  return x.ok === false ? isString(x.error) : x.ok === true && isBatch(x);
}

export function parseSession(raw: unknown): StoredSession | undefined {
  if (!isRecord(raw) || !isString(raw.key) || !isRound(raw.round)) return undefined;
  if (raw.outcome !== null && !isOutcome(raw.outcome)) return undefined;
  // A made-up sentence that does not parse, or that the tool could not have drawn (a word off its slot's list, an
  // empty word, a shape it never makes), is dropped on its own, not repaired: the app draws a new one.
  const generated = isGeneratedSentence(raw.generated) && couldBeDrawn(raw.generated.slots, raw.generated.words) ? { generated: raw.generated } : {};
  const edited = isString(raw.edited) ? { edited: raw.edited } : {}; // the user's own sentence, which needs no generated one
  return { key: raw.key, round: raw.round, outcome: raw.outcome as Outcome | null, ...generated, ...edited };
}

/** The stored session, or undefined. A stored record that does not parse is removed, so the next load (and a reload) starts clean instead of meeting it again. */
export function loadSession(store: KeyValueStore | undefined): StoredSession | undefined {
  const raw = readJson(store, SESSION_KEY);
  const session = parseSession(raw);
  if (!session && raw !== undefined) removeKey(store, SESSION_KEY);
  return session;
}
export const saveSession = (store: KeyValueStore | undefined, session: StoredSession) => writeJson(store, SESSION_KEY, session);

/**
 * The mark on a batch being made: the key of its inputs, stored only while
 * the engine has them. A load that finds it is in a tab that stopped in the
 * middle of that batch (it crashed, ran out of memory or was closed), and
 * making the same batch again may be what stops it, on every reload.
 */
export const RUNNING_KEY = 'elegant-passwords:running:v1';
export const markRunning = (store: KeyValueStore | undefined, key: string) => writeJson(store, RUNNING_KEY, key);
export const clearRunning = (store: KeyValueStore | undefined) => removeKey(store, RUNNING_KEY);
export function loadRunning(store: KeyValueStore | undefined): string | undefined {
  const raw = readJson(store, RUNNING_KEY);
  return isString(raw) ? raw : undefined;
}

/** Forget the session: its record, and the mark on a batch it never finished. */
export function clearSession(store: KeyValueStore | undefined): void {
  removeKey(store, SESSION_KEY);
  clearRunning(store);
}
