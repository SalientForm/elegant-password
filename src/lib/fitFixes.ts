// When no password can be made from a configuration, the ways out: single
// changes, each tried twice with the engine before it is offered, so a fix
// named is one that makes passwords. The checks before generation (configProblems,
// drawProblems) cannot catch every case: a sentence can fit the rules on paper
// and still compress no shorter than the maximum. Each front end words the
// fixes its own way (tep names flags, config keys or review lines; the page
// names its fields).

import { runInputs, type GenerateInputs } from './engine';
import type { SentenceOptions } from './fromSentence';
import type { Requirements } from './generate';
import { MAX_INITIALS, MAX_LENGTH, MAX_SHORTHAND, MIN_LENGTH } from './validation';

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
  /** What tries each change: the engine, unless a caller has its own (the page's tests count its calls). */
  engine?: (inputs: GenerateInputs) => { ok: boolean };
  /** Stop trying after this long, in milliseconds, with the fixes found so far: a failed try draws several sentences, and the page runs this on its own thread. */
  budgetMs?: number;
}

/** How long the search may take by default: half the core's line for slow work (budget.ts's SLOW_MS), on a typical laptop. */
export const FIT_FIXES_BUDGET_MS = 1000;

/**
 * The budget a call without its own uses: FIT_FIXES_BUDGET_MS. A test that
 * checks which fixes are found raises it for its own file, so a machine
 * loaded by the other test files does not cut the search short; nothing
 * else changes it.
 */
export const FIT_FIXES_DEFAULTS = { budgetMs: FIT_FIXES_BUDGET_MS };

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
  const { sentenceOptions = true, optionLimit = 3, ruleLimit = 2, engine = runInputs, budgetMs = FIT_FIXES_DEFAULTS.budgetMs } = opts;
  const { req } = inputs;
  const deadline = performance.now() + budgetMs;
  // Past the deadline every try fails, so the search ends with what it has found. A change is confirmed by a second
  // trial: drawing and fitting are random, so a value that works only now and then (a sentence that just fits) would
  // otherwise be offered one run and not the next, and could fail when applied.
  const trial = (r: Requirements, s: SentenceOptions) => performance.now() < deadline && engine({ ...inputs, req: { ...r, count: 1 }, sentenceOptions: s }).ok;
  const works = (r: Requirements, s: SentenceOptions = inputs.sentenceOptions) => trial(r, s) && trial(r, s);
  const fixes: FitFix[] = [];
  let limit = optionLimit;
  const tryReq = <K extends keyof Requirements>(key: K, value: Requirements[K]) => {
    if (fixes.length < limit && req[key] !== value && works({ ...req, [key]: value })) fixes.push({ kind: 'req', key, value });
  };
  const trySentence = <K extends keyof SentenceOptions>(key: K, value: SentenceOptions[K]) => {
    if (fixes.length < limit && inputs.sentenceOptions[key] !== value && works(req, { ...inputs.sentenceOptions, [key]: value })) fixes.push({ kind: 'sentence', key, value });
  };

  // The options, which shorten or ease the sentence: the site's rules stay as they are.
  tryReq('separator', '');
  tryReq('glue', true);
  tryReq('includeNumber', false);
  tryReq('madeUp', 0);
  for (let n = req.initials + 1; n <= MAX_INITIALS; n++) {
    const before = fixes.length;
    tryReq('initials', n);
    if (fixes.length > before) break;
  }
  for (let n = req.shorthand + 1; n <= MAX_SHORTHAND; n++) {
    const before = fixes.length;
    tryReq('shorthand', n);
    if (fixes.length > before) break;
  }
  if (sentenceOptions) {
    trySentence('shrink', 'ends');
    trySentence('allowDropping', true);
    trySentence('smallWordInitials', true);
    trySentence('padding', true);
  }

  // The rules: the nearest value that works.
  limit = fixes.length + ruleLimit;
  if (fixes.length < limit && req.maxLength < MAX_LENGTH) {
    const max = nearest(req.maxLength + 1, MAX_LENGTH, (n) => works({ ...req, maxLength: n }));
    if (max !== undefined) fixes.push({ kind: 'req', key: 'maxLength', value: max });
  }
  if (fixes.length < limit && req.minLength > MIN_LENGTH) {
    const min = nearest(req.minLength - 1, MIN_LENGTH, (n) => works({ ...req, minLength: n }));
    if (min !== undefined) fixes.push({ kind: 'req', key: 'minLength', value: min });
  }
  for (const key of COUNT_KEYS) {
    if (fixes.length >= limit || req[key] === 0) continue;
    const n = nearest(req[key] - 1, 0, (v) => works({ ...req, [key]: v }));
    if (n !== undefined) fixes.push({ kind: 'req', key, value: n });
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

const COUNTED: Partial<Record<keyof Requirements, string>> = { minUppercase: 'uppercase letter', minLowercase: 'lowercase letter', minDigits: 'digit', minSymbols: 'symbol' };
const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

/** A fix as a phrase that follows "To make passwords, …": "raise the maximum length to 11". Front ends add where to change it. */
export function describeFix(fix: FitFix): string {
  if (fix.kind === 'sentence') {
    if (fix.key === 'shrink') return 'shrink long words to their first and last letters';
    return `turn ${SENTENCE_LABELS[fix.key]} ${fix.value ? 'on' : 'off'}`;
  }
  const v = fix.value;
  switch (fix.key) {
    case 'maxLength':
      return `raise the maximum length to ${String(v)}`;
    case 'minLength':
      return `lower the minimum length to ${String(v)}`;
    case 'minUppercase':
    case 'minLowercase':
    case 'minDigits':
    case 'minSymbols':
      return v === 0 ? `require no ${COUNTED[fix.key]}s` : `require at most ${plural(v as number, COUNTED[fix.key]!)}`;
    case 'separator':
      return v === '' ? 'set the separator to none' : `set the separator to "${String(v)}"`;
    case 'glue':
    case 'includeNumber':
      return `turn ${fix.key === 'glue' ? 'glue' : 'include a number'} ${v ? 'on' : 'off'}`;
    case 'madeUp':
      return v === 0 ? 'use no made-up nouns' : `use ${plural(v as number, 'made-up noun')}`;
    case 'initials':
      return `use ${plural(v as number, 'capital initial')}`;
    case 'shorthand':
      return `use ${plural(v as number, 'two-letter word')}`;
    default:
      return `set ${fix.key} to ${String(v)}`;
  }
}
