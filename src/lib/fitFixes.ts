// When no password can be made from a configuration, the ways out: single
// changes, each tried twice with the engine before it is offered, so a fix
// named is one that makes passwords. The checks before generation (configProblems,
// drawProblems) cannot catch every case: a sentence can fit the rules on paper
// and still compress no shorter than the maximum. Each front end words the
// fixes its own way (tep names flags, config keys or review lines; the page
// names its fields).
//
// What is offered depends on the configuration alone: every try draws from a
// source seeded with what is tried, and the search is bounded by how many
// tries it makes and by the fitting work they may spend between them, never
// by a clock. The same configuration gets the same fixes on every run, on a
// loaded machine as on an idle one.

import { inputsKey, runInputs, type GenerateInputs } from './engine';
import { FIT_BUDGET, type SentenceOptions } from './fromSentence';
import type { FitWork, Requirements } from './generate';
import { repeatableRandom, type RandomSource } from './random';
import { plural } from './text';
import { FIELD_LABELS, MAX_INITIALS, MAX_LENGTH, MAX_SHORTHAND, MIN_LENGTH, MUST_CONTAIN } from './validation';

/** One change that makes passwords: a requirement or a fitting option set to a value. */
export type FitFix =
  | { kind: 'req'; key: keyof Requirements; value: Requirements[keyof Requirements] }
  | { kind: 'sentence'; key: keyof SentenceOptions; value: SentenceOptions[keyof SentenceOptions] };

export interface FitFixOptions {
  /** Offer changes to the fitting options too (tep config does not ask them, so it leaves them out). */
  sentenceOptions?: boolean;
  /** At most this many changes to the options, which come first: they keep the site's rules, which the user usually cannot change. */
  optionLimit?: number;
  /** At most this many changes to the rules, after the options. */
  ruleLimit?: number;
  /**
   * What tries each change: the engine, unless a caller has its own (the page's tests count its calls). It is handed
   * the source to draw from, the same for the same inputs, so that a try ends the same way every time, and what is
   * left of the fitting work the whole search may spend.
   */
  engine?: (inputs: GenerateInputs, rng: RandomSource, work: FitWork) => { ok: boolean };
  /** Stop after this many tries of the engine, with the fixes found so far: a failed try draws several sentences, and the page runs this on its own thread. */
  maxTrials?: number;
}

/** How many times a change is tried before it is offered: every one of them must make passwords. */
export const FIT_FIX_TRIALS = 2;

/**
 * The most tries of the engine one search makes by default. A search that
 * finds its fixes makes 8 to some 50 (a failed try of a drawn sentence
 * takes some 40 ms on a typical laptop, of the user's own a millisecond or
 * two); the cap is for the configuration no single change helps, where
 * every one of a hundred tries would fail. Counted, not timed, so a slow
 * machine finds what a fast one does.
 */
export const FIT_FIXES_MAX_TRIALS = 64;

/**
 * The fitting work one search may spend over all its tries: what one batch
 * may (FIT_BUDGET in fromSentence.ts). A try of an ordinary sentence spends
 * a few thousand units; a long sentence under rules nothing meets could
 * spend a batch's whole budget on every try. When it is spent the tries
 * left make nothing, so the search ends with the fixes found so far.
 */
export const FIT_FIXES_WORK = FIT_BUDGET;

const COUNT_KEYS = ['minUppercase', 'minDigits', 'minSymbols', 'minLowercase'] as const;
/** How far a length is moved one step at a time before the rest of the range is searched by halves. */
const LINEAR_STEPS = 8;

/**
 * The single changes that make passwords where these inputs make none.
 * At most `optionLimit` changes to the options come first, then to the rules; within the rules,
 * the smallest change: the lowest maximum, the highest minimum and count
 * that work. Empty when no single change works. For inputs that made no
 * passwords: the inputs as they are are not tried again here.
 */
export function fitFixes(inputs: GenerateInputs, opts: FitFixOptions = {}): FitFix[] {
  const { sentenceOptions = true, optionLimit = 3, ruleLimit = 2, engine = runInputs, maxTrials = FIT_FIXES_MAX_TRIALS } = opts;
  const { req } = inputs;
  let trials = 0;
  const work: FitWork = { left: FIT_FIXES_WORK };
  // Once the tries are spent every further one fails, so the search ends with what it has found. A change is
  // confirmed by a second trial: drawing and fitting are random, so a value that works only now and then (a sentence
  // that just fits) could fail when applied. Each trial draws from a source seeded with what it tries and which
  // trial it is, so the same change gets the same answer every time it is tried, in this search and the next.
  const works = (r: Requirements, s: SentenceOptions = inputs.sentenceOptions) => {
    const tried: GenerateInputs = { ...inputs, req: { ...r, count: 1 }, sentenceOptions: s };
    const key = inputsKey(tried);
    for (let n = 0; n < FIT_FIX_TRIALS; n++) {
      if (trials >= maxTrials) return false;
      trials++;
      if (!engine(tried, repeatableRandom(`${n}:${key}`), work).ok) return false;
    }
    return true;
  };
  const fixes: FitFix[] = [];
  let limit = optionLimit;
  /** Offer a change when there is room for one more, it is a change, and it works; true when it was offered. */
  const tryReq = <K extends keyof Requirements>(key: K, value: Requirements[K]) => {
    if (fixes.length >= limit || req[key] === value || !works({ ...req, [key]: value })) return false;
    fixes.push({ kind: 'req', key, value });
    return true;
  };
  const trySentence = <K extends keyof SentenceOptions>(key: K, value: SentenceOptions[K]) => {
    const options = inputs.sentenceOptions;
    if (fixes.length >= limit || options[key] === value || !works(req, { ...options, [key]: value })) return false;
    fixes.push({ kind: 'sentence', key, value });
    return true;
  };

  // The options, which shorten or ease the sentence: the site's rules stay as they are.
  tryReq('separator', '');
  tryReq('glue', true);
  tryReq('includeNumber', false);
  tryReq('madeUp', 0);
  for (const [key, most] of [['initials', MAX_INITIALS], ['shorthand', MAX_SHORTHAND]] as const) {
    for (let n = req[key] + 1; n <= most; n++) if (tryReq(key, n)) break;
  }
  if (sentenceOptions) {
    trySentence('shrink', 'ends');
    trySentence('allowDropping', true);
    trySentence('smallWordInitials', true);
    trySentence('padding', true);
  }

  // The rules: the nearest value that works, a length first, then a count.
  limit = fixes.length + ruleLimit;
  const rules = [
    { key: 'maxLength', from: req.maxLength + 1, to: MAX_LENGTH, movable: req.maxLength < MAX_LENGTH },
    { key: 'minLength', from: req.minLength - 1, to: MIN_LENGTH, movable: req.minLength > MIN_LENGTH },
    ...COUNT_KEYS.map((key) => ({ key, from: req[key] - 1, to: 0, movable: req[key] !== 0 })),
  ] as const;
  for (const { key, from, to, movable } of rules) {
    const value = fixes.length < limit && movable ? nearest(from, to, (n) => works({ ...req, [key]: n })) : undefined;
    if (value !== undefined) fixes.push({ kind: 'req', key, value });
  }
  return fixes;
}

/**
 * The value nearest `from` (moving toward `to`) that works: one step at a
 * time first, since the nearest is usually close; then, if `to` works, by
 * halves over the rest. Undefined when none does.
 */
function nearest(from: number, to: number, works: (n: number) => boolean): number | undefined {
  const step = from <= to ? 1 : -1;
  let n = from;
  for (let i = 0; i < LINEAR_STEPS; i++, n += step) {
    if (step > 0 ? n > to : n < to) return undefined;
    if (works(n)) return n;
  }
  if (step > 0 ? n > to : n < to) return undefined;
  if (!works(to)) return undefined;
  // n does not work, to does: the boundary lies between.
  let bad = n - step;
  let good = to;
  while (Math.abs(good - bad) > 1) {
    const mid = Math.trunc((good + bad) / 2);
    if (works(mid)) good = mid;
    else bad = mid;
  }
  return good;
}

const SENTENCE_LABELS: Record<keyof SentenceOptions, string> = {
  shrink: 'shrinking',
  shrinkFrom: 'shrink words from',
  allowDropping: 'dropping words',
  smallWordInitials: 'small-word initials',
  targetLength: 'compress toward',
  padding: 'padding',
  lengthTag: 'length tag',
};

/** How each requirement's fix reads, given the value it is set to. */
const REQ_FIXES: Partial<Record<keyof Requirements, (v: never) => string>> = {
  maxLength: (v: number) => `raise the maximum length to ${v}`,
  minLength: (v: number) => `lower the minimum length to ${v}`,
  ...Object.fromEntries(MUST_CONTAIN.map(({ key, one }) => [key, (v: number) => (v === 0 ? `require no ${one}s` : `require at most ${plural(v, one)}`)])),
  separator: (v: string) => (v === '' ? 'set the separator to none' : `set the separator to "${v}"`),
  glue: (v: boolean) => `turn ${FIELD_LABELS.glue} ${v ? 'on' : 'off'}`,
  includeNumber: (v: boolean) => `turn ${FIELD_LABELS.includeNumber} ${v ? 'on' : 'off'}`,
  madeUp: (v: number) => (v === 0 ? 'use no made-up nouns' : `use ${plural(v, 'made-up noun')}`),
  initials: (v: number) => `use ${plural(v, 'capital initial')}`,
  shorthand: (v: number) => `use ${plural(v, 'two-letter word')}`,
};

/** A fix as a phrase that follows "To make passwords, …": "raise the maximum length to 11". Front ends add where to change it. */
export function describeFix(fix: FitFix): string {
  if (fix.kind === 'req') return REQ_FIXES[fix.key]?.(fix.value as never) ?? `set ${fix.key} to ${String(fix.value)}`;
  return fix.key === 'shrink' ? 'shrink long words to their first and last letters' : `turn ${SENTENCE_LABELS[fix.key]} ${fix.value ? 'on' : 'off'}`;
}
