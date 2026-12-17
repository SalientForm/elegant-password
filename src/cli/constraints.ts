// What each of tep config's questions may offer, given the answers so far
// (spec §7.2). A choice is allowed when the answers, the choice, and the
// loosest value of every question not yet answered pass configProblems: so
// an allowed answer always leaves a way to finish, and later questions only
// narrow what earlier ones allowed. On the review screen there is nothing
// left unanswered, and a choice is checked against every other answer. A
// choice no sentence can be drawn for (drawProblems) is allowed with a
// warning: tep draws the nearest sentence and fits it.
// Pure: the wizard asks, this decides.

import { defaultSort } from '../lib/pipeline';
import { configProblems, drawProblems, reachableBits, type Problem } from '../lib/consistency';
import { defaultTypingMode, typingModes, type TypingMode } from '../lib/difficulty';
import { separatorChoices } from '../lib/choices';
import { defaultRequirements, type Requirements } from '../lib/generate';
import { minimalBits, modeLabel, profileValues, PROFILE_KEYS, unusedIn } from '../lib/modeProfiles';
import { catalog, derived, limits } from '../lib/catalog';
import { RULE_KEYS } from '../lib/sitePresets';
import { commas, plain } from '../lib/messages';
import { capitalise, withoutFullStop } from '../lib/text';

import { bound, explainProblem } from './messages';
import { countAtTerminal, countPiped, defaultSortHint, describeValue, fieldNamed, fieldsIn, modeNames, parseValue, reqField, siteNames, strengthNames, type CliField, type ConfigField, type ConfigModel } from './fields';

/** How long working out one question's choices may take, in milliseconds on a typical laptop (user decision, 2026-10-20). src/cli/walk.test.ts asserts it as work; pnpm measure:wizard times it, naming the questions over it. */
export const QUESTION_BUDGET_MS = 750;
/** The time past which pnpm measure:wizard fails a question: the core's line for slow work, limits.json's slowMs (user decision, 2026-10-21). The budget is the target, this is the failure. */
export const questionFailMs = () => limits().slowMs;

/**
 * What the wizard has been told: a config file's contents as far as they
 * are answered, and what the wizard remembers beside them. A rule or an
 * option that is absent is not answered yet. The rules are over the site
 * preset, or every rule when set one by one; the output is the count and
 * order, when set. The app mode (there is only one), the sentence section
 * and the swaps are carried over from a loaded file untouched: the wizard
 * does not ask about them.
 */
export interface Answers extends Omit<ConfigModel, 'options'> {
  /** Absent until the options are answered. Set one by one: every option asked or filled in so far, by field name. */
  options?: ConfigModel['options'];
  /** Explicit keys retained when a loaded file has options hidden in the current mode. */
  loadedOptions?: string[];
  /** Values the pasted rules or a loaded file asked for that could not be kept, for the review to show; never saved. */
  dropped?: { field: string; value: unknown; from: DroppedFrom; reason: string }[];
}

/** What asked for a value that was dropped: a loaded file, or pasted rules. */
export type DroppedFrom = 'file' | 'paste';

export const noAnswers = (): Answers => ({ rules: {}, output: {}, sentence: {} });

/** The options set one by one, by field name: none while they are unanswered or follow the mode's preset. */
export const optionsSet = (a: Answers): Record<string, unknown> => (typeof a.options === 'object' ? a.options : {});

/**
 * The value a question not yet answered is checked with, the one that rules out least: for a count the least it
 * can be and for a switch off, but for those named here and in presets.json's cli.wizard.loosest.
 */
export const loosestValues = (): Readonly<Record<string, unknown>> =>
  derived('cli.loosest', (c) => ({
    ...Object.fromEntries([...fieldsIn('rules'), ...fieldsIn('options')].map((f) => [f.name, f.kind.type === 'int' ? f.kind.min : false])),
    'max-length': c.shared.limits.maxLength,
    symbols: c.layout.typing.allSymbols,
    strength: minimalBits(),
    'ease-swaps': defaultRequirements().easeSwaps,
    ...c.shared.presets.cli.wizard.loosest,
  }));

/**
 * No single value is loosest for glue (joining words shortens a sentence,
 * which helps a short maximum and hurts a long minimum) or the separator:
 * an unanswered one is tried each way presets.json's cli.wizard.variants
 * lists, and a choice is allowed when any way works.
 */
const variants = (): readonly Readonly<Record<string, unknown>>[] => catalog().shared.presets.cli.wizard.variants;

const presetRules = (site: string) => siteNames().find((s) => s.name === site)!.value.rules;

/** The requirements these answers stand for, with `fill` for anything unanswered. */
export function reqOf(a: Answers, fill: Readonly<Record<string, unknown>> = loosestValues()): Requirements {
  const req = { ...defaultRequirements() } as unknown as Record<string, unknown>;
  const preset = a.site ? presetRules(a.site) : undefined;
  for (const key of RULE_KEYS) {
    const f = reqField(key)!;
    req[key] = f.name in a.rules ? a.rules[f.name] : preset ? preset[key] : fill[f.name];
  }
  const profile = profileValues(a.typingMode ?? defaultTypingMode(), req as unknown as Requirements) as unknown as Record<string, unknown>;
  const options = optionsSet(a);
  for (const key of PROFILE_KEYS) {
    const f = reqField(key)!;
    req[key] = a.options === 'preset' ? profile[key] : f.name in options ? options[f.name] : fill[f.name];
  }
  req.count = (a.output.count as number | undefined) ?? countAtTerminal();
  return req as unknown as Requirements;
}

/** The values these fields hold in requirements, by field name. */
export const valuesOf = (fields: readonly CliField[], req: Requirements): Record<string, unknown> => Object.fromEntries(fields.map((f) => [f.name, req[f.target.key as keyof Requirements]]));

/** The requirements these answers stand for with the mode's preset for every option: what an option not yet asked starts from. */
export const presetReq = (a: Answers) => reqOf({ ...a, options: 'preset' });

/** The options the answers' typing mode has no use for, by field name. */
export const unusedOptions = (a: Answers) => new Set(unusedIn(a.typingMode ?? defaultTypingMode()).map((u) => reqField(u.key)!.name));

/** Whether a rule or an option has been answered, itself or by the site preset or the mode's preset. */
const isAnswered = (a: Answers, f: CliField) => (f.group === 'rules' ? a.site !== undefined || f.name in a.rules : a.options === 'preset' || f.name in optionsSet(a));

/** The rules and options that are still unanswered, by name. */
const unanswered = (a: Answers) => new Set([...fieldsIn('rules'), ...fieldsIn('options')].filter((f) => !isAnswered(a, f)).map((f) => f.name));

/**
 * The problems with these answers: none when some completion of what is
 * unanswered passes configProblems, else the problems of the loosest one.
 */
export const problemsWith = (a: Answers) => loosest(a, problemsFor);

/**
 * What stops a sentence being drawn for these answers: none when some
 * completion of what is unanswered can be drawn for. Not a contradiction:
 * tep draws the nearest sentence and fits it, so a choice with these is
 * allowed, with a warning.
 */
export const drawingWith = (a: Answers) => loosest(a, drawingFor);

function loosest(a: Answers, problemsFor: (req: Requirements) => Problem[]): Problem[] {
  const open = unanswered(a);
  let first: Problem[] | undefined;
  for (const variant of variants()) {
    const keys = Object.keys(variant);
    if (keys.length && !keys.every((k) => open.has(k))) continue; // only vary what is unanswered
    const problems = problemsFor(reqOf(a, { ...loosestValues(), ...variant }));
    if (!problems.length) return [];
    first ??= problems;
    // Glue and the separator cannot mend the rules themselves (only a separator the rules forbid, which a variant changes).
    if (problems.every((p) => p.source === 'rules' && !p.fields.includes('separator'))) break;
  }
  return first ?? [];
}

/**
 * A check, remembered: the same requirements come up again and again (a
 * question's choices, the review, the next question), and planning a set
 * that cannot be drawn walks every sentence shape. `same` gives the
 * requirements a result is shared between.
 */
function remembered<T>(check: (req: Requirements) => T, same = (req: Requirements) => req): (req: Requirements) => T {
  const known = new Map<string, T>();
  return (req) => {
    const key = JSON.stringify(same(req), Object.keys(req).sort());
    if (!known.has(key)) {
      const result = check(req);
      if (known.size > 5000) known.clear();
      known.set(key, result);
    }
    return known.get(key) as T;
  };
}
const problemsFor = remembered(configProblems);
const drawingFor = remembered(drawProblems);
/** What the rules reach does not turn on the target, nor on stopping at the shortest that meets it. */
const reachFor = remembered(reachableBits, (req) => ({ ...req, targetBits: 0, shortest: false }));

/** The answers a field's answer is kept in: the rule values, the option values, or the output's. */
export const kept = (a: Answers, f: CliField) => (f.group === 'rules' ? a.rules : f.group === 'options' ? optionsSet(a) : a.output);

/** These answers with one field set. An option set while the options follow the mode's preset changes nothing: the preset's value stands. */
export function withField(a: Answers, f: CliField, value: unknown): Answers {
  const group = f.group === 'rules' || f.group === 'options' ? f.group : 'output';
  return { ...a, [group]: a[group] === 'preset' ? 'preset' : { ...kept(a, f), [f.name]: value } };
}

/** A field's value under these answers (answered or filled in). */
export const valueIn = (a: Answers, f: CliField) => {
  if (f.target.kind === 'req') return reqOf(a, loosestValues())[f.target.key];
  if (f.target.kind === 'output') return f.target.key === 'count' ? ((a.output.count as number | undefined) ?? countAtTerminal()) : (a.output.sort ?? defaultSort());
  return a.sentence[f.name];
};

/** How a reason refers to the answers that rule a choice out: the review line a field is on, or undefined before the review, when it is their question. */
export type Where = (field: CliField) => number | undefined;

/** Why these answers cannot stand, naming the answers that rule them out; undefined when they can. */
export function whyNot(a: Answers, own: readonly string[], where: Where): string | undefined {
  const [p] = problemsWith(a);
  if (!p) return undefined;
  const req = reqOf(a);
  const title = explainProblem(p, req, (f) => {
    const line = where(f);
    return line ? { kind: 'wizard', line, label: f.label } : { kind: 'default' };
  }).title;
  // A separator the rules forbid comes down to the rule as well: spaces, or the allowed symbols.
  const fields = p.code === 'separator-not-allowed' ? [...p.fields, req.separator === ' ' ? ('allowSpaces' as const) : ('allowedSymbols' as const)] : p.fields;
  const blocking = fields
    .map((k) => reqField(k))
    .filter((f): f is ConfigField => !!f && !own.includes(f.name) && isAnswered(a, f));
  const lines = [...new Set(blocking.map(where).filter((n) => n !== undefined))];
  const labels = [...new Set(blocking.map((f) => f.label))];
  if (lines.length) return plain('cli.why.seeLines', { problem: withoutFullStop(title), lines: commas(lines.map(String)) });
  if (labels.length) return plain('cli.why.fromAnswers', { problem: withoutFullStop(title), labels: commas(labels) });
  return title;
}

// ---------------------------------------------------------------- shapes

export interface Choice<T> {
  value: T;
  label: string;
  hint?: string;
  /** Why it cannot be chosen; set means disabled. */
  blocked?: string;
  /** Can be chosen, but worth knowing first (a strength the rules cannot reach). */
  warning?: string;
}

/** What every question has: what it asks, what it starts on, and the answers with its answer taken. */
export interface Question<T> {
  /** The fields the question sets, so a reason never names the question itself as what rules a choice out. */
  own?: string[];
  message: string;
  initial?: T;
  apply(a: Answers, value: T): Answers;
}

export interface SelectShape<T> extends Question<T> {
  kind: 'select';
  choices: Choice<T>[];
}

export interface NumberShape extends Question<number> {
  kind: 'number';
  /** Every value from min to max is allowed. */
  min: number;
  max: number;
  initial: number;
  /** Why the value just outside each end is not allowed, for the refusal. */
  below?: string;
  above?: string;
  /** The widest the field could ever be, for refusing what is not a number in range at all. */
  limits: { min: number; max: number };
}

export interface TextShape extends Question<string> {
  kind: 'text';
  placeholder?: string;
  /** Why an answer is refused, or undefined to accept it. */
  validate(value: string): string | undefined;
}

export type Shape = SelectShape<unknown> | NumberShape | TextShape;

/** The warning on a choice no sentence can be drawn for. */
export const drawingWarning = () => plain('cli.question.drawingWarning');

/** Mark each choice: blocked with the reason when it leads to a contradiction; warned when no sentence can be drawn for it. */
function check<T>(a: Answers, choices: Omit<Choice<T>, 'blocked'>[], apply: (a: Answers, v: T) => Answers, own: readonly string[], where: Where): Choice<T>[] {
  return choices.map((c) => {
    if (c.value === OTHER_BITS) return c; // asks for a number next, checked then
    const next = apply(a, c.value);
    const blocked = whyNot(next, own, where);
    if (blocked) return { ...c, blocked };
    return !c.warning && drawingWith(next).length ? { ...c, warning: drawingWarning() } : c;
  });
}

/** The typing mode question. With options following the preset, a mode whose preset contradicts the rules is not allowed. */
export function modeShape(a: Answers, where: Where): SelectShape<TypingMode> {
  const apply = (x: Answers, typingMode: TypingMode) => ({ ...x, typingMode });
  const modes = modeNames().map((m) => ({ value: m.value, label: m.label, hint: typingModes().find((t) => t.id === m.value)!.hint }));
  return {
    kind: 'select',
    message: plain('cli.question.mode'),
    choices: check(a, modes, apply, ['mode'], where),
    initial: a.typingMode ?? defaultTypingMode(),
    apply,
  };
}

export type RulesHow = { kind: 'site'; site: string } | { kind: 'paste' } | { kind: 'each' };

/** Where the site's rules come from: a preset, pasted text, or each rule. */
export function rulesHowShape(a: Answers, where: Where): SelectShape<RulesHow> {
  const apply = (x: Answers, how: RulesHow): Answers =>
    how.kind === 'site' ? { ...x, site: how.site, rules: {} } : how.kind === 'each' && x.site ? { ...x, site: undefined, rules: { ...rulesOf(x) } } : x;
  const presets = siteNames().map((s) => ({ value: { kind: 'site' as const, site: s.name }, label: s.label, hint: s.value.note }));
  const own = fieldsIn('rules').map((f) => f.name);
  return {
    kind: 'select',
    message: plain('cli.question.rules'),
    choices: [
      ...check(a, presets, apply, own, where),
      { value: { kind: 'paste' }, label: plain('cli.question.rules.paste'), hint: plain('cli.question.rules.pasteHint') },
      { value: { kind: 'each' }, label: plain('cli.question.rules.each'), hint: plain('cli.question.rules.eachHint') },
    ],
    initial: presets.find((p) => p.value.site === a.site)?.value,
    apply,
  };
}

/** Every rule value these answers stand for, by field name. */
export const rulesOf = (a: Answers) => valuesOf(fieldsIn('rules'), reqOf(a));

/**
 * Use the mode's options as they are, or set each. Set each while asking
 * for the first time: only the options the mode has no use for are filled
 * in (with the preset's neutral values); the rest are asked. From the
 * review (`prefill`): every option starts from the preset's value.
 */
export function optionsHowShape(a: Answers, where: Where, prefill = false): SelectShape<'preset' | 'each'> {
  const apply = (x: Answers, how: 'preset' | 'each'): Answers => {
    if (how === 'preset') return { ...x, options: 'preset', loadedOptions: undefined };
    if (typeof x.options === 'object') return x;
    const unused = unusedOptions(x);
    return { ...x, options: valuesOf(fieldsIn('options').filter((f) => prefill || unused.has(f.name)), presetReq(x)) };
  };
  const mode = modeLabel(a.typingMode ?? defaultTypingMode());
  return {
    kind: 'select',
    message: plain('cli.question.options'),
    choices: [
      ...check(a, [{ value: 'preset' as const, label: plain('cli.question.options.preset', { mode }), hint: plain('cli.question.options.presetHint') }], (x) => apply(x, 'preset'), fieldsIn('options').map((f) => f.name), where),
      { value: 'each' as const, label: plain('cli.question.options.each'), hint: plain('cli.question.options.eachHint') },
    ],
    initial: typeof a.options === 'object' ? 'each' : a.options,
    apply,
  };
}

/** The question for one field, shaped by the answers. `defaults` suggests a starting value (a loaded file's, or pasted rules') where it is allowed. */
export function fieldShape(f: CliField, a: Answers, where: Where, defaults: Record<string, unknown> = {}): Shape {
  // "Another number of bits" sets nothing yet: the number asked next does.
  const apply = (x: Answers, v: unknown) => (v === OTHER_BITS ? x : withField(x, f, v));
  // What the question starts on: the answer it has, else the suggestion, else the mode's preset for an option and, for a rule, the site preset's or the Typical site's.
  const preset = () => {
    if (f.target.kind !== 'req') return valueIn(a, f);
    const req = f.group === 'options' ? presetReq(a) : reqOf(a, defaultRuleFill());
    return req[f.target.key];
  };
  const answered = f.name in kept(a, f) ? valueIn(a, f) : undefined;
  const fallback = answered ?? defaults[f.name] ?? preset();
  const message = capitalise(f.label);
  const k = f.kind;

  if (k.type === 'int' && k.max - k.min > 20) return numberShape(f, a, where, message, fallback as number);

  let options: Omit<Choice<unknown>, 'blocked'>[];
  switch (k.type) {
    case 'int':
      options = Array.from({ length: k.max - k.min + 1 }, (_, i) => ({ value: k.min + i, label: String(k.min + i) }));
      break;
    case 'bool':
      options = [true, false].map((value) => ({ value, label: capitalise(describeValue(f, value)) }));
      break;
    case 'choice':
      options = k.choices.map((c) => ({ value: c.value, label: c.label, hint: c.hint }));
      break;
    case 'separator':
      options = separatorChoices(reqOf(a)).map((c) => ({ value: c.value, label: c.label, hint: c.hint }));
      break;
    case 'strength': {
      // What the rules reach with the answers so far and, for options not yet asked, the mode's preset: the values they start from.
      const reach = reachFor(reqOf(apply(a, minimalBits()), { ...loosestValues(), ...valuesOf(fieldsIn('options'), presetReq(a)) }));
      const withPreset = unanswered(apply(a, minimalBits())).size > 0;
      // The bits to one decimal place, as the table shows them.
      const warning = (bits: number) => plain(withPreset ? 'cli.question.strength.beyondWithPreset' : 'cli.question.strength.beyond', { bits: bits.toFixed(1), mode: modeLabel(a.typingMode ?? defaultTypingMode()) });
      options = strengthNames().map((s) => ({
        value: s.bits,
        label: plain('config.describe.strengthPreset', { label: s.label, bits: s.bits }),
        ...(reach !== undefined && s.bits > reach ? { warning: warning(reach) } : {}),
      }));
      if (typeof fallback === 'number' && !strengthNames().some((s) => s.bits === fallback)) options.push({ value: fallback, label: plain('config.describe.bits', { bits: fallback }) });
      options.push({ value: OTHER_BITS, label: plain('cli.question.strength.other'), hint: plain('cli.question.strength.otherHint', { max: limits().maxTargetBits }) });
      break;
    }
    case 'symbols':
      return symbolsShape(f, a, where, message, fallback as string);
    default:
      throw new Error(`no question for ${f.name}`);
  }
  return {
    kind: 'select',
    own: [f.name],
    message,
    choices: check(a, options, apply, [f.name], where),
    initial: fallback,
    apply,
  };
}

/** Rules set one by one start from the Typical site rules, not from the loosest. */
const defaultRuleFill = () => derived('cli.defaultRuleFill', () => valuesOf(fieldsIn('rules'), defaultRequirements()));

/** A number in a range, found by trying values: binary search where the field is monotonic (lengths), every value otherwise. */
function numberShape(f: CliField, a: Answers, where: Where, message: string, fallback: number): NumberShape {
  const k = f.kind as { type: 'int'; min: number; max: number };
  const ok = (n: number) => problemsWith(withField(a, f, n)).length === 0;
  let min = k.min;
  let max = k.max;
  // A length is found by halving: allowed maximums run from the smallest that works up to the top, allowed minimums from the bottom up to the largest that works.
  if (f.name === 'max-length') min = bound(k.min, k.max, ok) ?? k.max + 1;
  else if (f.name === 'min-length') max = bound(k.min, k.max, ok, true) ?? k.min - 1;
  else {
    while (min <= max && !ok(min)) min++;
    while (max >= min && !ok(max)) max--;
  }
  // Just past either end of what is allowed there is always a reason.
  const why = (n: number) => whyNot(withField(a, f, n), [f.name], where)!;
  const initial = fallback >= min && fallback <= max ? fallback : fallback < min ? min : max;
  return {
    kind: 'number',
    own: [f.name],
    message,
    min,
    max,
    initial,
    ...(min > k.min ? { below: why(min - 1) } : {}),
    ...(max < k.max ? { above: why(max + 1) } : {}),
    limits: { min: k.min, max: k.max },
    apply: (x, n) => withField(x, f, n),
  };
}

function symbolsShape(f: CliField, a: Answers, where: Where, message: string, fallback: string): TextShape {
  const apply = (x: Answers, v: string) => withField(x, f, v);
  return {
    kind: 'text',
    own: [f.name],
    message: plain('cli.question.symbols', { question: message }),
    initial: fallback,
    placeholder: plain('cli.question.symbols.placeholder'),
    validate(value) {
      const parsed = parseValue(f, value, plain('cli.question.symbols.spacesHow'));
      if (!parsed.ok) return plain('cli.question.symbols.invalid', { problem: parsed.error });
      return whyNot(apply(a, value), [f.name], where);
    },
    apply,
  };
}

/** The strength choice that asks for a number of bits instead. */
export const OTHER_BITS = -1;

/** A number of bits for the strength target: any from 0 to limits.json's maxTargetBits (a target out of reach is a warning, not a contradiction). */
export function bitsShape(initial: number): NumberShape {
  const f = fieldNamed('strength')!;
  return { kind: 'number', own: [f.name], message: plain('cli.question.bits'), min: 0, max: limits().maxTargetBits, initial, limits: { min: 0, max: limits().maxTargetBits }, apply: (x, n) => withField(x, f, n) };
}

/** Change the count and order from their defaults? */
export function outputHowShape(): SelectShape<boolean> {
  return {
    kind: 'select',
    message: plain('cli.question.output', { terminal: countAtTerminal(), piped: countPiped(), sort: defaultSortHint() }),
    choices: [
      { value: false, label: plain('cli.question.output.keep') },
      { value: true, label: plain('cli.question.output.change') },
    ],
    initial: false,
    apply: (a) => a,
  };
}
