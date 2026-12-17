// Draws sentences for a set of site requirements: plans the sentence shape
// that meets the strength target in the fewest characters, counts its bits
// exactly, and draws the words. fromSentence.ts makes every password from
// the sentence; generate() puts the two together.

import { memo } from './cache';
import { catalog, derived } from './catalog';
import type { Difficulty } from './difficulty';
import { easedText, plainOf } from './ease';
import { formsOf, grammar, initialsOf, isListWord, isMadeUpNoun, madeUpNouns, numberPlacements, pools, shapes as allShapes, templates, twoLettersOf, type Form, type Slot, type Template } from './grammar';
import { twoLetter } from './language';
import { isFarShift, isPinkyStretch, type TypingProfile } from './keyboard';
import { LengthModel } from './lengthModel';
import { cryptoRandom, randomInt, weightedIndex, type RandomSource } from './random';
import { letterCount, plural, wordList } from './text';
import { endPreference, type Mapping } from './swaps';
import type { AppliedTwist } from './twists';
import { allowedSymbolSet, countUpper, isSymbol, MAX_LENGTH, MUST_CONTAIN, RequirementsError, separatorProblem, validate, type RequirementCheck, type Requirements } from './validation';

// The requirements, their rule checks and the checks every password must pass live in validation.ts; re-exported so callers keep one import for requirements.
export * from './validation';

/** A strength preset: `id` is its name in a configuration (`options.strength`), `aliases` its other names. */
export const STRENGTH_PRESETS: readonly { id: string; aliases: readonly string[]; label: string; bits: number; hint: string }[] = [
  { id: 'minimal', aliases: [], label: 'Minimal', bits: 4, hint: "Just the site's rules: for Minimal-quick typing or a throwaway account" },
  { id: 'everyday', aliases: [], label: 'Everyday', bits: 40, hint: 'Accounts with login rate limits' },
  { id: 'strong', aliases: [], label: 'Strong', bits: 50, hint: 'Email, banking, most important accounts' },
  { id: 'very-strong', aliases: [], label: 'Very strong', bits: 60, hint: 'Accounts worth a dedicated offline attack' },
  { id: 'master-password', aliases: ['master'], label: 'Master password', bits: 72, hint: 'Password manager or disk encryption' },
];

export interface Plan {
  /** The sentence shape, without the number. */
  template: Template;
  /** Exact entropy: log2 of the number of passwords this plan can produce. */
  bits: number;
  meetsTarget: boolean;
  expectedLength: number;
  breakdown: { slot: Slot | 'position' | 'separator' | 'initial' | 'shorthand' | 'madeUp'; label: string; poolSize: number; bits: number }[];
  /** Bits lost because the length limits rule out some word combinations. */
  lengthPenaltyBits: number;
  /** Awkward words were typed with their deliberate swaps (zero bits: a fixed rule). */
  easeSwaps?: boolean;
  /** The length window was cut to the shortest that meets the target (see Requirements.shortest). */
  shortest?: boolean;
  /** The longest password this plan makes: the narrowed window's top when `shortest`, else the maximum length. */
  maxLength: number;
}

/** A generated word's part of speech, 'yours' for a word from the user's own sentence, or 'fluff' for padding. */
export type WordRole = Slot | 'yours' | 'fluff';

/** Each role's name: the slots' (grammar.json), your own words' and padding's. */
export const roleLabels = (): Readonly<Record<WordRole, string>> => derived('generate.roleLabels', (c) => ({ ...c.language.grammar.slotLabels, yours: 'your word', fluff: 'padding' }));

/** Label for a word chip: a made-up noun in a noun slot gets its own label; your own words and padding never do. */
export function roleLabel(word: { original: string; slot: WordRole }): string {
  return word.slot === 'noun' && isMadeUpNoun(word.original) ? 'made-up noun' : roleLabels()[word.slot];
}

/**
 * One password with everything the UI says about it. Plain data, so it can
 * be stored and restored. The strength and difficulty figures come from
 * `scoreCold(password, hint)` alone, so they are the same wherever the
 * password appears and however it was arrived at.
 */
export interface Suggestion {
  password: string;
  /** What to remember: the sentence the password came from. */
  hint: string;
  /** Words as typed, after twists, with the word they came from. */
  words: { text: string; original: string; slot: WordRole }[];
  /** Plain-language log of changes made to fit the requirements. */
  steps: string[];
  twists: AppliedTwist[];
  /** Bits added by where the twists landed, scored cold from the hint. */
  twistBits: number;
  /** Number of distinct ways the twists could have landed on these words. */
  twistOptions: number;
  /** This password's separator: the same in every gap. */
  separator: string;
  /** How many separators it was drawn from: Auto's choices under these rules, 1 when there was no draw. */
  separatorOptions: number;
  /** What the draw adds to the bits: log2(separatorOptions). */
  separatorBits: number;
  /**
   * The session's figure, for an attacker who knows this tool and this session's swaps: scored cold from the password
   * and hint over that list, plus the separator's draw. Shown in the session only; not a score.
   */
  bits: number;
  /** Strength: for an attacker who knows English and the usual habits, not this tool. From the password alone (strength.ts). */
  strength: number;
  /** Raw: brute force over the characters used. From the password alone (strength.ts). */
  raw: number;
  typing: TypingProfile;
  difficulty: Difficulty;
  /** 0-100: how closely the password still looks like its hint; see score.ts. */
  memorability: number;
  checks: RequirementCheck[];
}

export interface GenerateResult {
  /** The plan the sentence was drawn from (a kept sentence's shape under these rules); absent when its shape no longer fits them. */
  plan?: Plan;
  /** The separators each password's was drawn from (one when there was no draw); each suggestion names its own. */
  separators: string[];
  suggestions: Suggestion[];
  warnings: string[];
  /** The sentence every suggestion was built from: the one passed in, or a new draw. */
  sentence: GeneratedSentence;
  /** That sentence as fitting typed it, after step 1a (fromSentence.ts's SentenceResult.words). */
  words: string[];
}

/**
 * A made-up sentence, kept from batch to batch until the user draws a new
 * one: the template's slots with any number placed, and the words as
 * written, one per slot (the hint). Plain data, so it can be stored and
 * restored.
 */
export interface GeneratedSentence {
  slots: Slot[];
  words: string[];
}

/** The symbol the form and the config's messages offer as an example of a separator of your own. */
export const SEPARATOR_EXAMPLE = ';';

/** The typing rules that keep a symbol from being picked by the tool, and how each says why. */
export const COMFORT_RULES = [
  { on: 'avoidPinkyStretch', test: isPinkyStretch, why: 'needs a pinky stretch' },
  { on: 'shiftReach', test: isFarShift, why: "needs a Shift key out of one hand's reach" },
] as const;

/** Why the tool never picks this symbol on its own under these rules, or undefined when it may. */
export const uncomfortable = (c: string, req: Requirements) => COMFORT_RULES.find((rule) => req[rule.on] && rule.test(c))?.why;

/** Allowed symbols the tool may pick on its own, honouring the pinky rule and the Shift-reach rule. */
export const comfortableSymbols = (req: Requirements): string[] => allowedSymbolSet(req).filter((c) => !uncomfortable(c, req));

/**
 * The symbols Auto draws a separator from: every allowed symbol that is
 * comfortable to type (no pinky stretch while that rule is on, no far Shift
 * while Keep Shift within reach is on) and that Strength does not read as a
 * vowel (`@ ! |`, the language's vowelStandIns: between words they make the words beside
 * them read as English, and Strength low).
 */
export const autoSymbols = (req: Requirements): string[] => {
  const standIns = catalog().language.language.vowelStandIns;
  return comfortableSymbols(req).filter((c) => !standIns.includes(c));
};

/**
 * The separators a password's is drawn from under these rules. Auto: its
 * symbols (autoSymbols); with none, a space if the site takes one, else
 * nothing (the words run together).
 * Never a problem, so a change of site rules can never leave it invalid.
 * Space, None or a symbol chosen by hand: that one, which must be allowed.
 */
export function separatorsFor(req: Requirements): string[] {
  if (req.separator === 'auto') {
    const symbols = autoSymbols(req);
    return symbols.length ? symbols : [req.allowSpaces ? ' ' : ''];
  }
  const problem = separatorProblem(req.separator, req);
  if (problem) throw new RequirementsError(problem);
  return [req.separator];
}

/** What drawing one separator from these choices adds: log2 of their number, once per password, 0 for one. */
export const separatorBits = (choices: readonly unknown[]) => Math.log2(Math.max(1, choices.length));

/** One separator for a whole password, drawn at random when there are several; with one, nothing is drawn. */
export const drawSeparator = (choices: readonly string[], rng: RandomSource = cryptoRandom): string => choices[choices.length > 1 ? randomInt(choices.length, rng) : 0]!;

/**
 * The symbol used to close the sentence when separators do not supply
 * enough. Never the separator character itself: a password must not end
 * with its separator (see trimSeparators), so closing marks are drawn from
 * the other allowed symbols whenever there is one.
 */
export function closingSymbol(req: Requirements, allowed: string[], separator = ''): string | undefined {
  const other = closingChoices(req, allowed, separator);
  return endPreference().find((s) => other.includes(s)) ?? other[0];
}

/**
 * The symbols a password's closing mark is drawn from: the comfortable
 * allowed ones other than the separator (if every allowed symbol is a pinky
 * stretch, a stretch beats failing the rule). Each password draws its own,
 * so a batch does not all end in the same mark.
 */
export function closingChoices(req: Requirements, allowed: readonly string[], separator = ''): string[] {
  const comfortable = comfortableSymbols(req);
  return (comfortable.length ? comfortable : allowed).filter((s) => s !== separator);
}

/** Why closing marks are needed but none can be used, for the error message. */
export function noClosingProblem(allowed: readonly string[], separator: string): string {
  return allowed.length > 0 && allowed.every((s) => s === separator)
    ? `Symbols are required, but the only allowed symbol is the separator "${separator}", which cannot end a password. Allow another symbol or require fewer.`
    : 'Symbols are required, but no allowed symbols are listed.';
}

/**
 * A password never starts or ends with a space, and the separator counts as
 * a space for this: ";test;" with ";" as the separator is "test". Applied to
 * every password the app makes, as the last step.
 */
export function trimSeparators(password: string, separator: string): string {
  const edge = new Set([' ', ...(separator && separator !== 'auto' ? [separator] : [])]);
  let start = 0;
  let end = password.length;
  while (start < end && edge.has(password[start]!)) start++;
  while (end > start && edge.has(password[end - 1]!)) end--;
  return password.slice(start, end);
}

/** Join tokens with the separator, except after glued tokens. */
export function joinTokens(words: readonly string[], glue: readonly boolean[], separator: string): string {
  return words.map((w, i) => (i < words.length - 1 && !glue[i] ? w + separator : w)).join('');
}

const sum = (numbers: readonly number[]) => numbers.reduce((a, b) => a + b, 0);

/** A template with its number placed, and how each of its slots is typed. */
interface Shape extends Template {
  forms: readonly Form[];
}

// The length model counts words as typed: with deliberate swaps on, a whole
// word's pool holds its swapped spellings, so a swap that shortens a word
// ("bricks" -> "brix") is counted at its typed length and the count stays
// exact. No two words share a swapped spelling, so the pool sizes, and the
// bits, are the same as for the words as written.
const typedPool = memo((pool: readonly string[]): readonly string[] => pool.map(easedText));

/**
 * Each way a slot is typed: what it really chooses from, as typed, given
 * its slot's pool; how a short form types a word; and its name in the plan's
 * breakdown, from its slot's.
 */
const FORMS: Record<Form, { pool: (pool: readonly string[], eased: boolean) => readonly string[]; typed?: (word: string) => string; label: (slot: string) => string }> = {
  num: { pool: (pool) => pool, label: (slot) => slot },
  word: { pool: (pool, eased) => (eased ? typedPool(pool) : pool), label: (slot) => slot },
  initial: { pool: memo(initialsOf), typed: (word) => word[0]!.toUpperCase(), label: (slot) => `${slot} initial` },
  shorthand: { pool: memo(twoLettersOf), typed: twoLetter, label: (slot) => `${slot} (two letters)` },
  madeUp: { pool: madeUpNouns, label: () => 'made-up noun' },
};

/** What each slot of a shape chooses from, as typed. */
function slotPools(shape: Shape, req: Requirements): (readonly string[])[] {
  const p = pools(req.comfort, req.minDigits, req.easeSwaps);
  return shape.slots.map((slot, i) => FORMS[shape.forms[i]!].pool(p[slot], req.easeSwaps));
}

/** A pool's shortest and longest word, as the length model counts them, and the fewest letters a word in it has. */
const bounds = memo((pool: readonly string[]) => ({
  min: Math.min(...pool.map((w) => w.length)),
  max: Math.max(...pool.map((w) => w.length)),
  letters: Math.min(...pool.map(letterCount)),
}));

/**
 * Length models hold only their counts (the word groups are shared per
 * pool), about 12 KB; the one used longest ago is dropped when the cache is
 * full. 1,000 holds three plans at the widest lengths. They are kept for
 * each catalogue, whose word lists the pools are cut from.
 */
const modelCache = () => derived('generate.models', () => new Map<string, LengthModel>());
export const MODEL_CACHE_LIMIT = 1000;

/** How many length models planning holds, for the tests. */
export const cachedModelCount = (): number => modelCache().size;

function modelFor(shape: Shape, slotPools: readonly (readonly string[])[], req: Requirements): LengthModel {
  const key = `${req.comfort}:${req.minDigits}:${req.easeSwaps}:${shape.slots.join(' ')}:${shape.forms.join(' ')}`;
  const models = modelCache();
  const cached = models.get(key);
  const model = cached ?? new LengthModel(slotPools);
  if (cached) models.delete(key); // to the end of the Map: the most recently used
  else if (models.size >= MODEL_CACHE_LIMIT) models.delete(models.keys().next().value!);
  models.set(key, model);
  return model;
}

interface Variant {
  shape: Shape;
  model: LengthModel;
  count: number;
  /** Letter-count range the words must fill, after separators and closing marks. */
  lo: number;
  hi: number;
}

interface Candidate {
  plan: Plan;
  /** One per number placement; sampled in proportion to how many passwords each can make. */
  variants: Variant[];
}

/** What planning a template needs from the rules, worked out once, and what it met on the way. */
interface PlanContext {
  allowed: string[];
  /** The separators each password's is drawn from. */
  separators: string[];
  /**
   * The first of them, which planning uses for all: every choice of a draw is one symbol, so each takes the same room,
   * counts the same toward the symbol rule and leaves a closing mark to draw.
   */
  separator: string;
  closing: string | undefined;
  withNumber: boolean;
  /** A shape was skipped because its separators fall short with no closing mark to make up the rest. */
  noClosing?: boolean;
  /** A shape was skipped because it cannot offer the uppercase rule enough letters. */
  tooFewLetters?: boolean;
}

function planContext(req: Requirements): PlanContext {
  validate(req);
  const allowed = allowedSymbolSet(req);
  const separators = separatorsFor(req);
  const separator = separators[0]!;
  return { allowed, separators, separator, closing: closingSymbol(req, allowed, separator), withNumber: req.includeNumber || req.minDigits > 0 };
}

/** The plan for one template under these rules: its variants (one per number placement) and their exact count. Undefined when no sentence of its shapes fits. */
function candidateFor(template: Template, req: Requirements, ctx: PlanContext): Candidate | undefined {
  const { separator } = ctx;
  const shapes = (ctx.withNumber ? numberPlacements(template) : [template]).map(({ slots }): Shape => ({ slots, forms: formsOf(slots, req) }));
  const small = grammar().slotPriorities.small;
  let variants: Variant[] = [];
  for (const shape of shapes) {
    const { slots, forms } = shape;
    // Gluing: a number, or a small word typed as its initial, takes no separator after it.
    const glued = req.glue ? slots.slice(0, -1).filter((slot, i) => slot === 'num' || (forms[i] === 'initial' && small.includes(slot))).length : 0;
    const separators = slots.length - 1 - glued;
    // Closing marks: whatever symbols the separators do not supply.
    const closing = Math.max(0, req.minSymbols - (isSymbol(separator) ? separators : 0));
    if (closing > 0 && ctx.closing === undefined) {
      ctx.noClosing = true;
      continue;
    }
    const overhead = separators * separator.length + closing;
    const lo = req.minLength - overhead;
    const hi = req.maxLength - overhead;
    if (hi <= 0) continue;
    const choices = slotPools(shape, req);
    const ranges = choices.map(bounds);
    // The fewest letters any sentence of this shape can offer the uppercase rule: initials give 1, two-letter words 2,
    // whole words the shortest in their pool as typed (a swap can drop letters: "cks" -> "x"), numbers none; made-up
    // nouns are never recased, so they are not counted on either. One letter cannot be both a capital and a
    // lowercase letter, and a shape below the two rules is never planned, so every password can meet them.
    if (sum(ranges.map((r, i) => (forms[i] === 'madeUp' ? 0 : r.letters))) < req.minUppercase + req.minLowercase) {
      ctx.tooFewLetters = true;
      continue;
    }
    // When even the shortest words overshoot or the longest fall short, its count is 0 and its length model need not be built.
    if (sum(ranges.map((r) => r.min)) > hi || sum(ranges.map((r) => r.max)) < lo) continue;
    const model = modelFor(shape, choices, req);
    const count = model.count(lo, hi);
    if (count > 0) variants.push({ shape, model, count, lo, hi });
  }
  const drawBits = separatorBits(ctx.separators);
  const maxLength = req.shortest ? narrowed(variants, req, drawBits) : req.maxLength;
  variants = variants.filter((v) => v.count > 0);
  const count = sum(variants.map((v) => v.count));
  if (count === 0) return undefined;

  const first = shapes[0]!;
  // The sentences the windows allow, times the separator's draw: every choice multiplies them alike.
  const bits = Math.log2(count) + drawBits;
  const row = (slot: Plan['breakdown'][number]['slot'], label: string, poolSize: number) => ({ slot, label, poolSize, bits: Math.log2(poolSize) });
  const breakdown = slotPools(first, req).map((pool, i) => {
    const form = first.forms[i]!;
    return row(form === 'word' ? first.slots[i]! : form, FORMS[form].label(grammar().slotLabels[first.slots[i]!]), pool.length);
  });
  if (shapes.length > 1) breakdown.push(row('position', 'number position', shapes.length));
  if (drawBits > 0) breakdown.push(row('separator', 'separator', ctx.separators.length));
  const expectedLength = sum(variants.map((v) => (v.model.meanLength(v.lo, v.hi) + req.minLength - v.lo) * v.count)) / count;
  const lengthPenaltyBits = Math.max(0, sum(breakdown.map((b) => b.bits)) - bits);
  return { variants, plan: { template, bits, meetsTarget: bits >= req.targetBits, expectedLength, breakdown, lengthPenaltyBits, easeSwaps: req.easeSwaps, shortest: req.shortest, maxLength } };
}

/**
 * The shortest window that meets the target: the variants' windows are cut,
 * together, to the fewest characters at which their summed count reaches
 * 2^(targetBits less the separator's draw, which multiplies every count
 * alike) (one length when the first that fits already does). Every
 * variant keeps the same password length, so the sum is taken length by
 * length. Returns the longest password the cut windows allow; when no cut
 * reaches the target the windows stay as they are and the maximum is the
 * rule's, so the plan is honest about falling short.
 */
function narrowed(variants: Variant[], req: Requirements, drawBits: number): number {
  const need = 2 ** (req.targetBits - drawBits);
  let total = 0;
  for (let length = req.minLength; length <= req.maxLength; length++) {
    const lettersOf = (v: Variant) => length - (req.minLength - v.lo); // less this variant's separators and closing marks
    for (const v of variants) if (lettersOf(v) <= v.hi) total += v.model.count(lettersOf(v), lettersOf(v));
    if (total < need) continue;
    for (const v of variants) {
      v.hi = Math.min(v.hi, lettersOf(v));
      v.count = v.model.count(v.lo, v.hi);
    }
    return length;
  }
  return req.maxLength;
}

/** Why requirements that pass ruleProblems still cannot be planned. */
export interface PlanProblem {
  /**
   * 'no-fit': no sentence fits the length window; 'too-few-letters': none
   * has enough letters to capitalise; 'no-closing': symbols are required
   * and the only allowed one is the separator, which cannot end a
   * password; 'rules': ruleProblems would have said it first.
   */
  code: 'no-fit' | 'too-few-letters' | 'no-closing' | 'rules';
  message: string;
}

/**
 * The best plan under these rules, or why no shape fits. With `firstFit` it
 * stops at the first shape that fits instead of comparing them all, for
 * callers that only need to know whether the rules can be planned.
 */
function planning(req: Requirements, firstFit = false): Candidate | PlanProblem {
  const ctx = planContext(req);
  let best: Candidate | undefined;
  for (const template of templates()) {
    const candidate = candidateFor(template, req, ctx);
    if (candidate && (!best || better(candidate.plan, best.plan))) best = candidate;
    if (best && firstFit) break;
  }
  if (best) return best;
  // A shape whose separators do not supply the symbols, with no closing mark to make up the rest, is skipped,
  // not fatal: a longer sentence has more separators ("only ;" and 5 symbols fits six words).
  if (ctx.noClosing) return { code: 'no-closing', message: noClosingProblem(ctx.allowed, ctx.separator) };
  const { minLength, maxLength, minUppercase, minLowercase } = req;
  if (ctx.tooFewLetters) {
    const letters = minLowercase > 0 ? `${minUppercase + minLowercase} letters for ${minUppercase} capitals and ${minLowercase} lowercase letters` : `${minUppercase} letters to capitalise`;
    return { code: 'too-few-letters', message: `No sentence between ${minLength} and ${maxLength} characters has ${letters}. Raise the maximum length or use fewer initials, two-letter words and made-up nouns.` };
  }
  // "with 8 uppercase letters and a digit": the required characters that take room in the window.
  const counts = MUST_CONTAIN.filter(({ key }) => req[key] > 0).map(({ key, one }) => (req[key] === 1 ? `${one === 'uppercase letter' ? 'an' : 'a'} ${one}` : plural(req[key], one)));
  return { code: 'no-fit', message: `No sentence fits between ${minLength} and ${maxLength} characters${counts.length ? ` with ${wordList(counts, 'and')}` : ''}. Try widening the length range${counts.length ? ' or requiring fewer characters' : ''}.` };
}

export function plan(req: Requirements): Candidate {
  const found = planning(req);
  if ('code' in found) throw new RequirementsError(found.message);
  return found;
}

/**
 * Why `plan(req)` would throw, or undefined when it would not: the same
 * message, found faster, since it stops at the first shape that fits
 * instead of comparing them all. For callers that only need to know
 * whether the requirements can be planned at all (the CLI's wizard asks
 * this of every choice it offers).
 */
export function planProblem(req: Requirements): PlanProblem | undefined {
  try {
    const found = planning(req, true);
    return 'code' in found ? found : undefined;
  } catch (e) {
    if (e instanceof RequirementsError) return { code: 'rules', message: e.message };
    throw e;
  }
}

/** Prefer plans that meet the target; among those, the shortest; otherwise the strongest. */
function better(a: Plan, b: Plan): boolean {
  if (a.meetsTarget !== b.meetsTarget) return a.meetsTarget;
  if (!a.meetsTarget) return a.bits > b.bits;
  if (Math.abs(a.expectedLength - b.expectedLength) > 1e-9) return a.expectedLength < b.expectedLength;
  return a.template.slots.length < b.template.slots.length;
}

/** True when the first lowercase letter of a word capitalises within one hand's reach of a Shift key. */
const nearCapital = (word: string) => !isFarShift((word.match(/[a-z]/)?.[0] ?? 'a').toUpperCase());

/**
 * The order words take the capitals in: the first eligible word first, like
 * a sentence. With `nearShift`, words whose first letter capitalises within
 * one hand's reach of a Shift key come first, so the capital lands on one of
 * them whenever the sentence has one; the rest follow, so the uppercase rule
 * is met even when the words in reach have too few letters for it. A fixed
 * rule, so it is not counted as bits.
 */
function capitalOrder(
  words: readonly string[],
  /** Words whose case is part of what was chosen (made-up nouns); never recased. */
  fixedCase: (i: number) => boolean,
  nearShift: boolean,
): number[] {
  const any = words.flatMap((w, j) => (!fixedCase(j) && /[a-z]/.test(w) ? [j] : []));
  const near = nearShift ? any.filter((j) => nearCapital(words[j]!)) : [];
  return [...near, ...any.filter((j) => !near.includes(j))];
}

/**
 * One capital goes on the first letter of a word, like a sentence. More than
 * one puts whole words in capitals ("SLEEPY-otters ..."), so Shift is held
 * once instead of the case flipping back and forth. The words are taken in
 * `capitalOrder`.
 */
export function applyUppercase(
  words: readonly string[],
  minUppercase: number,
  /** Words whose case is part of what was chosen (made-up nouns); never recased. */
  fixedCase: (i: number) => boolean = () => false,
  nearShift = false,
): string[] {
  const out = [...words];
  // Capital initials and ALL-CAPS made-up nouns already count toward the rule.
  let upper = countUpper(out.join(''));
  for (const i of capitalOrder(out, fixedCase, nearShift)) {
    if (upper >= minUppercase) break;
    upper -= countUpper(out[i]!);
    out[i] = minUppercase === 1 ? out[i]!.replace(/[a-z]/, (c) => c.toUpperCase()) : out[i]!.toUpperCase();
    upper += countUpper(out[i]!);
  }
  return out;
}

/** What is left of an allowance of fitting work (FIT_BUDGET in fromSentence.ts), counted down as the work is done. */
export interface FitWork {
  left: number;
}

export interface GenerateOptions {
  rng?: RandomSource;
  /** Mappings twists are drawn from. Defaults to all built-in mappings. */
  mappings?: readonly Mapping[];
  /**
   * An allowance of fitting work shared with other batches: a caller that
   * makes many batches for one answer (fitFixes) hands each the same one,
   * and a batch stops fitting when it is spent. Without one a batch has its
   * own budget only.
   */
  work?: FitWork;
}

/**
 * Mappings whose output only uses characters the site accepts, and never the
 * separator: a password never starts or ends with its separator, so a swap
 * that put it at a word's edge would be trimmed away and leave the password
 * short.
 */
export function usableMappings(mappings: readonly Mapping[], req: Requirements, separator = ''): Mapping[] {
  return mappings.filter((m) => !mappingBlock(m, req, separator));
}

/** Why a mapping cannot be used under these rules and this separator, or undefined when it can: the reason the swaps panel shows. */
export function mappingBlock(m: Pick<Mapping, 'to'>, req: Requirements, separator = ''): string | undefined {
  const allowed = allowedSymbolSet(req);
  for (const c of m.to) {
    if (/[a-z0-9]/.test(c)) continue;
    const why = !allowed.includes(c) ? 'is not an allowed symbol' : c === separator ? 'is the separator, which never comes from a swap' : uncomfortable(c, req);
    if (why) return `"${c}" ${why}`;
  }
  return undefined;
}

/**
 * Whether some settings draw this sentence: a template's shape, bare or with
 * its number placed; each word as written on its slot's full list, whatever
 * the comfort; a number in the grammar's number range, or of 2 to maxDigits
 * digits, without a leading zero; made-up nouns only in the noun slots before
 * the first real noun. An empty word is on no list. It takes the two arrays
 * rather than a GeneratedSentence, so a stored record is checked before it
 * is trusted as one.
 */
export function couldBeDrawn(slots: readonly Slot[], words: readonly string[]): boolean {
  if (words.length !== slots.length || !allShapes().some((shape) => String(shape.slots) === String(slots))) return false;
  const { maxDigits, numberRange } = grammar();
  let realNoun = false;
  return slots.every((slot, i) => {
    const word = words[i]!;
    if (slot === 'num') return /^[1-9]\d*$/.test(word) && word.length <= maxDigits && (word.length > 1 || (Number(word) >= numberRange.min && Number(word) <= numberRange.max));
    if (slot === 'noun' && !realNoun && isMadeUpNoun(word)) return true;
    if (slot === 'noun') realNoun = true;
    return isListWord(slot, word);
  });
}

/** A drawn sentence and the plan it was drawn from; a kept sentence has no plan when its shape is not one the rules as they are now draw. */
export interface Draw {
  sentence: GeneratedSentence;
  /** Under the nearest rules when `nearest`: counted for the rules the sentence was drawn for, judged against the target the user set. */
  plan?: Plan;
  /** Set when no sentence the tool draws fits the rules, so the nearest was drawn for fitting to finish. */
  nearest?: boolean;
}

/**
 * The nearest rules a sentence can be drawn for, when none can be for
 * these: no letter or symbol counts (fitting meets those), then the shortest
 * sentence at any length. Undefined when even those draw nothing.
 */
function nearestRules(req: Requirements): Requirements | undefined {
  const counts = { ...req, minUppercase: 0, minLowercase: 0, minSymbols: 0 };
  return [counts, { ...counts, minLength: 1, maxLength: MAX_LENGTH, shortest: true, targetBits: 0 }].find((r) => !planProblem(r));
}

/** A draw as it is reported. A plan made under the nearest rules is judged against the user's target: the shortest-sentence rule drops the target to draw at all. */
const drawOf = (sentence: GeneratedSentence, p: Plan, req: Requirements, nearest: boolean): Draw => ({
  sentence,
  plan: nearest ? { ...p, meetsTarget: p.bits >= req.targetBits } : p,
  ...(nearest ? { nearest } : {}),
});

/**
 * Draw a sentence for these rules: the plan that meets the strength target in
 * the fewest characters (plan), then a variant in proportion to its count and
 * words uniformly within its length window. When no sentence fits the rules,
 * the nearest is drawn and fitting does the rest; only rules that contradict
 * each other throw.
 */
export function drawSentence(req: Requirements, rng: RandomSource = cryptoRandom): Draw {
  const found = planning(req);
  const nearest = 'code' in found;
  const rules = nearest ? nearestRules(req) : req;
  if (!rules) throw new RequirementsError((found as PlanProblem).message);
  const candidate = 'code' in found ? plan(rules) : found;
  const variant = candidate.variants[weightedIndex(candidate.variants.map((v) => v.count), rng)]!;
  const { slots, forms } = variant.shape;
  // Drawn as typed (with deliberate swaps on, a whole word's pool holds its swapped spelling), kept as written.
  const typed = variant.model.sample(variant.lo, variant.hi, rng);
  // The plan counts initials and two-letter words where its shape puts them, so the sentence is long enough to
  // reach the target once fitting types some words that way; the sentence itself holds a whole word for each,
  // drawn among those that type the same, and fitting chooses which words to type short.
  const p = pools(req.comfort, req.minDigits, req.easeSwaps);
  const words = typed.map((w, j) => {
    const short = FORMS[forms[j]!].typed;
    if (!short) return req.easeSwaps && forms[j] === 'word' ? plainOf(w) : w;
    const options = p[slots[j]!].filter((x) => short(x) === w);
    const word = options[randomInt(options.length, rng)]!;
    return req.easeSwaps ? plainOf(word) : word;
  });
  return drawOf({ slots: [...slots], words }, candidate.plan, req, nearest);
}

/** The plan a sentence's shape has under rules a sentence can be drawn for; undefined when its shape is not one they draw. */
function shapePlan(sentence: GeneratedSentence, req: Requirements): Plan | undefined {
  const ctx = planContext(req);
  const bare = String(sentence.slots.filter((slot) => slot !== 'num'));
  const template = templates().find((t) => String(t.slots) === bare);
  if (!template || sentence.slots.includes('num') !== ctx.withNumber) return undefined;
  const candidate = candidateFor(template, req, ctx);
  return candidate?.variants.some((v) => String(v.shape.slots) === String(sentence.slots)) ? candidate.plan : undefined;
}

/**
 * A kept sentence as a draw under the rules as they are now, so a batch
 * made from it says what the batch that drew it said: the plan its shape
 * has, for the strength panel, or, when no sentence can be drawn for these
 * rules, its plan under the nearest rules, as the nearest draw. No plan
 * when its shape is not one the rules draw.
 */
export function keptDraw(sentence: GeneratedSentence, req: Requirements): Draw {
  const problem = planProblem(req);
  if (problem?.code === 'rules') return { sentence }; // fitting says what contradicts
  const rules = problem ? nearestRules(req) : req;
  const p = rules && shapePlan(sentence, rules);
  return p ? drawOf(sentence, p, req, !!problem) : { sentence };
}

/** The warning when no sentence the tool draws fits the rules. */
export const NEAREST_WARNING = 'No sentence the tool draws fits these rules, so the nearest was drawn and fitted to them.';

/**
 * The most sentences one batch draws, the first included, while fitting
 * each one fails: then the last one's error stands.
 */
export const MAX_SENTENCE_DRAWS = 8;

/**
 * The most sentences one batch draws, the first included, while the plan
 * reaches the target but fitting takes every card below it: a shortened
 * sentence can read as fewer bits than its plan counted on. At the defaults
 * about one draw in 600 does, so a third all but never; and no more, since
 * under fitting options that miss every time each draw is one more fitting.
 */
export const MAX_TARGET_DRAWS = 3;

/** Bits short of the target as a warning says them: one decimal, or more where one would round up to the target ("39.97", never "40.0 bits, below the 40-bit target"). */
const bitsBelow = (bits: number, target: number) => [1, 2, 3].map((d) => bits.toFixed(d)).find((text) => Number(text) < target) ?? (Math.floor(bits * 1000) / 1000).toFixed(3);

/**
 * The warning when the fitted passwords do not reach the target: fitting
 * typed the sentence shorter than the plan counted on; or (`nearest`) the
 * rules leave room for no sentence the tool draws, so the fitting options
 * are not what holds the passwords back; or (`own`) the user's own sentence
 * is too short or too plain for it.
 */
export function fittedShortfallWarning(bits: number, req: Requirements, cause: 'fitting' | 'nearest' | 'own' = 'fitting'): string {
  const advice = {
    fitting: 'Shrink fewer words, compress toward a longer length, or use fewer initials and two-letter words.',
    nearest: 'Raise the maximum length or require fewer characters.',
    own: 'Use a longer sentence, shrink fewer words, or use fewer initials and two-letter words.',
  }[cause];
  return `Fitted to the rules and the fitting options, these passwords reach at most ${bitsBelow(bits, req.targetBits)} bits, below the ${req.targetBits}-bit target. ${advice}`;
}

/** The warning for a plan short of the target, so a front end that says it its own way can tell it apart. */
export function shortfallWarning(bits: number, req: Requirements): string {
  return (
    `The length limits allow at most ${bitsBelow(bits, req.targetBits)} bits, below the ${req.targetBits}-bit target. ` +
    `Raise the maximum length${req.comfort === 'relaxed' ? '' : ', relax typing comfort'}` +
    `${req.includeNumber || req.minDigits > 0 ? '' : ', or add a leading number'}.`
  );
}

export function fewerSwapsWarning(count: number, minimum: number): string {
  return (
    `${count === 1 ? 'One password has' : `${count} passwords have`} ${minimum === 1 ? 'no swaps' : `fewer than ${minimum} swaps`}: not enough swappable ` +
    'letters left. Raise the maximum length, use fewer initials or two-letter words, or enable more mappings.'
  );
}
