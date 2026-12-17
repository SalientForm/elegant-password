// tep config's questions (spec §7): the typing mode, the site's rules, the
// options, the output; then every answer on a numbered review screen to
// change or save. Every question is shaped by constraints.ts so that no
// answer can contradict another; if one ever gets through, that is a bug,
// said at once, and the question is asked again without it.

import { catalog } from '../lib/catalog';
import { defaultAppMode } from '../lib/choices';
import { drawProblems, warningsOf } from '../lib/consistency';
import { defaultTypingMode } from '../lib/difficulty';
import { runInputs } from '../lib/engine';
import { fitFixes } from '../lib/fitFixes';
import { defaultSentenceOptions, type SentenceOptions } from '../lib/fromSentence';
import { DEFAULT_MAPPING_SETTINGS } from '../lib/swaps';
import { modeLabel } from '../lib/modeProfiles';
import { defaultSort, inputsFor, presentSuggestions, type SortOrder } from '../lib/pipeline';
import { scoreReadings } from '../lib/readings';
import { mergeParsedRules, parseRuleText, rulesTextLengthProblem } from '../lib/ruleText';
import { defaultSitePreset } from '../lib/sitePresets';
import { commas, plain } from '../lib/messages';
import { capitalise, lowerFirst } from '../lib/text';
import {
  bitsShape,
  fieldShape,
  kept,
  modeShape,
  noAnswers,
  optionsHowShape,
  optionsSet,
  OTHER_BITS,
  outputHowShape,
  presetReq,
  problemsWith,
  reqOf,
  rulesHowShape,
  rulesOf,
  unusedOptions,
  valueIn,
  valuesOf,
  whyNot,
  type Answers,
  type DroppedFrom,
  type NumberShape,
  type Question,
  type SelectShape,
  type TextShape,
  type Where,
} from './constraints';
import { CliError, EXIT, ISSUES } from './errors';
import { countPiped, describeValue, fieldNamed, fieldsIn, siteNames, siteName, type CliField, type ConfigModel } from './fields';
import { Cancelled, wrapHanging, type Prompter } from './io';
import { explainProblem, explainWarning, fitFixesIntro, fitFixLines, type Refer } from './messages';
import { badges, PLAIN } from './output';

/** The site preset pasted rules and a file without one start from, by name. */
const defaultSite = () => siteName(defaultSitePreset());

/**
 * The order rules are asked in, each limiting the next (spec §7.1), presets.json's cli.wizard.ruleOrder. A lowercase
 * count comes from pasted rules, a flag or the file, never asked: sites almost never set one.
 */
const ruleOrder = () => catalog().shared.presets.cli.wizard.ruleOrder;

/** What the wizard can be told to do instead of the real thing, for tests of the bug path. */
export interface WizardHooks {
  /** Shape a field's question; the default is constraints.ts. A test passes one that lets a bad choice through. */
  fieldShape?: typeof fieldShape;
}

export type WizardResult = { kind: 'save'; answers: Answers } | { kind: 'quit' };

export interface WizardOptions {
  prompter: Prompter;
  /** The file being written, for the review's title. */
  file: string;
  hooks?: WizardHooks;
  /** Asked before saving; false goes back to the review. */
  confirmSave?: () => Promise<boolean>;
}

/** A line on the review screen and what choosing it changes. */
export interface ReviewLine {
  n: number;
  label: string;
  value: string;
  /** The question that changes it: the typing mode's, where the rules or the options come from, or one field's. */
  edit: 'mode' | 'rules-how' | 'options-how' | CliField;
  /** The fields this line stands for, for naming it in reasons. */
  fields: string[];
}

/** The review screen's lines for these answers. */
export function reviewLines(a: Answers): ReviewLine[] {
  const lines: Omit<ReviewLine, 'n'>[] = [];
  const value = (f: CliField) => describeValue(f, valueIn(a, f));
  const names = (fields: readonly CliField[]) => fields.map((f) => f.name);
  const fieldLine = (f: CliField, label = `  ${capitalise(f.label)}`, shown = value(f)) => ({ label, value: shown, edit: f, fields: [f.name] });
  const mode = modeLabel(a.typingMode ?? defaultTypingMode());
  lines.push({ label: plain('cli.review.typingMode'), value: mode, edit: 'mode', fields: ['mode'] });

  const rules = fieldsIn('rules');
  const preset = a.site ? siteNames().find((s) => s.name === a.site)! : undefined;
  const ruleLines = preset ? rules.filter((f) => f.name in a.rules) : rules;
  lines.push({
    label: plain('cli.review.siteRules'),
    value: preset ? plain(ruleLines.length ? 'cli.review.presetWith' : 'cli.review.preset', { label: preset.label, note: preset.value.note }) : plain('cli.review.oneByOne'),
    edit: 'rules-how',
    fields: names(rules.filter((f) => !ruleLines.includes(f))),
  });
  lines.push(...ruleLines.map((f) => fieldLine(f)));

  const options = fieldsIn('options');
  const unused = unusedOptions(a);
  const used = options.filter((f) => !unused.has(f.name));
  if (typeof a.options === 'object') lines.push({ label: plain('cli.review.options'), value: plain('cli.review.oneByOne'), edit: 'options-how', fields: names(options.filter((f) => unused.has(f.name))) }, ...used.map((f) => fieldLine(f)));
  else lines.push({ label: plain('cli.review.options'), value: plain('cli.review.optionsPreset', { mode, options: commas(used.map((f) => plain('cli.review.option', { label: f.label, value: value(f) }))) }), edit: 'options-how', fields: names(options) });
  for (const f of fieldsIn('output')) lines.push(fieldLine(f, f.name === 'count' ? plain('cli.review.count') : capitalise(f.label), f.name === 'count' && !('count' in a.output) ? plain('cli.review.countDefault', { terminal: value(f), piped: countPiped() }) : value(f)));
  return lines.map((l, i) => ({ ...l, n: i + 1 }));
}

/** The review's lines as shown: number, label and value in columns, a value that runs past `width` wrapped under its column. */
export function formatReview(lines: ReviewLine[], width = Number.POSITIVE_INFINITY): string[] {
  const labels = Math.max(...lines.map((l) => l.label.length));
  const index = String(lines.length).length;
  const column = index + 2 + labels + 2;
  return lines.flatMap((l) => wrapHanging(`${String(l.n).padStart(index)}  ${l.label.padEnd(labels)}  ${l.value}`, width, column));
}

/**
 * The question under the review. The prompter does not wrap a prompt's
 * title, and where the terminal wraps it the rest starts at the left edge,
 * outside the prompter's guide bar, so a narrow terminal gets the short
 * form. The box's width plus its 6 columns is the terminal's; the title's
 * mark and spaces take 3.
 */
export function reviewPrompt(count: number, noteWidth: number): string {
  const full = plain('cli.review.prompt', { count });
  return full.length + 3 <= noteWidth + 6 ? full : plain('cli.review.promptShort', { count });
}

/** Text after its lead ("Warning: ", an indent), wrapped to `width` with the lines after the first under the text. */
const hang = (lead: string, text: string, width: number) => wrapHanging(lead + text, width, lead.length);

/** Where each field is on the review screen. */
const whereIn = (lines: ReviewLine[]): Where => (f) => lines.find((l) => l.fields.includes(f.name))?.n;
const BEFORE_REVIEW: Where = () => undefined;
/** How a review message refers to a setting: by its line. */
const referIn = (lines: ReviewLine[]): Refer => (f) => ({ kind: 'wizard', line: whereIn(lines)(f) ?? 0, label: f.label });

/** The config file these answers make: the options the typing mode has no use for left out, but for those a loaded file states, overrides hidden by this mode included. */
export function modelOf({ loadedOptions, dropped, ...a }: Answers): ConfigModel {
  const unused = unusedOptions(a);
  return {
    ...a,
    appMode: a.appMode ?? defaultAppMode(),
    typingMode: a.typingMode ?? defaultTypingMode(),
    rules: a.site ? a.rules : rulesOf(a),
    options: typeof a.options === 'object' ? valuesOf(fieldsIn('options').filter((f) => !unused.has(f.name) || loadedOptions?.includes(f.name)), reqOf(a)) : 'preset',
  };
}

/** The answers a loaded config stands for. Rules a file leaves out are the defaults, as tep g reads them; options set one by one are the file's over the mode's preset. */
export function answersOf(model: ConfigModel): Answers {
  const a: Answers = { ...model, typingMode: model.typingMode ?? defaultTypingMode(), rules: { ...(model.site ? {} : rulesOf({ ...noAnswers(), site: defaultSite() })), ...model.rules } };
  return model.options === 'preset' ? a : { ...a, loadedOptions: Object.keys(model.options), options: { ...valuesOf(fieldsIn('options'), presetReq(a)), ...model.options } };
}

type Failed = { ok: false; error: string; fixes: string[] };
type Sampled = { ok: true; password: string; hint: string; badges: string } | Failed;

export class Wizard {
  private readonly p: Prompter;
  private readonly shapeField: typeof fieldShape;

  constructor(private readonly opts: WizardOptions) {
    this.p = opts.prompter;
    this.shapeField = opts.hooks?.fieldShape ?? fieldShape;
  }

  /** Ask everything, from the start or from a loaded file, then review until saved or quit. */
  async run(start?: Answers): Promise<WizardResult> {
    return this.review(start ? await this.repair(start) : await this.firstPass(noAnswers()));
  }

  // ------------------------------------------------------------ asking

  /**
   * The answers with a question's answer taken. One that lets a contradiction through is refused with the bug
   * message, said at once, and nothing is returned: the question is asked again without it.
   */
  private take<T>(a: Answers, shape: Question<T>, value: T, shown: string, where: Where): Answers | undefined {
    const next = shape.apply(a, value);
    const why = whyNot(next, shape.own ?? [], where);
    if (why === undefined) return next;
    this.p.error(plain('cli.wizard.bug.taken', { question: shape.message, shown, why, issues: ISSUES }));
    return undefined;
  }

  /**
   * Ask a select, keeping what it shapes: a question left with one allowed
   * choice is stated, not asked; one with none is a bug.
   */
  private async select<T>(a: Answers, shape: SelectShape<T>, where: Where, review = false): Promise<{ answers: Answers; value: T }> {
    const excluded = new Set<T>();
    for (;;) {
      const choices = shape.choices.map((c) => (excluded.has(c.value) ? { ...c, blocked: plain('cli.wizard.bug.blocked') } : c));
      const allowed = choices.filter((c) => !c.blocked);
      if (!allowed.length) throw this.deadEnd(shape.message, choices);
      const only = allowed.length === 1 && choices.length > 1 && !review ? allowed[0]! : undefined;
      if (only) {
        const why = choices.find((c) => c.blocked)?.blocked;
        this.p.info(plain(why ? 'cli.wizard.onlyChoiceWhy' : 'cli.wizard.onlyChoice', { question: shape.message, choice: only.label, why: why ? lowerFirst(why) : '' }));
      }
      const value = only
        ? only.value
        : await this.p.select<T>({
            message: shape.message,
            options: choices.map((c) => ({
              value: c.value,
              label: c.label,
              ...(c.blocked ? { hint: plain('cli.wizard.notAllowed', { why: c.blocked }), disabled: true } : c.warning ? { hint: plain('cli.wizard.warning', { warning: c.warning }) } : c.hint ? { hint: c.hint } : {}),
            })),
            initialValue: allowed.some((c) => c.value === shape.initial) ? shape.initial : allowed[0]!.value,
          });
      const answers = this.take(a, shape, value, choices.find((c) => c.value === value)!.label, where);
      if (answers) return { answers, value };
      if (only) throw this.deadEnd(shape.message, []);
      excluded.add(value);
    }
  }

  private deadEnd(message: string, choices: { label: string; blocked?: string }[]) {
    return new CliError(EXIT.unexpected, plain('cli.wizard.bug.deadEnd', { question: message }), [
      ...choices.filter((c) => c.blocked).map((c) => plain('cli.wizard.blockedChoice', { choice: c.label, why: c.blocked! })),
      plain('cli.wizard.bug.report', { issues: ISSUES }),
    ]);
  }

  private async number(a: Answers, shape: NumberShape, where: Where): Promise<Answers> {
    if (shape.min > shape.max) throw this.deadEnd(shape.message, []);
    const excluded = new Set<number>();
    for (;;) {
      const only = shape.min === shape.max && !excluded.has(shape.min);
      const because = shape.above || shape.below;
      if (only) this.p.info(plain(because ? 'cli.wizard.onlyValueWhy' : 'cli.wizard.onlyValue', { question: shape.message, value: shape.min, why: because ? lowerFirst(because) : '' }));
      const raw = only
        ? String(shape.min)
        : await this.p.text({
            message: plain('cli.wizard.numberQuestion', { question: shape.message, min: shape.min, max: shape.max }),
            initialValue: String(shape.initial),
            validate: (v) => {
              const t = v.trim();
              if (!/^\d+$/.test(t)) return plain('cli.wizard.number.notWhole', { min: shape.min, max: shape.max });
              const n = Number(t);
              if (n < shape.limits.min || n > shape.limits.max) return plain('cli.wizard.number.outOfRange', { n, min: shape.min, max: shape.max });
              if (n < shape.min || n > shape.max) {
                // The reason for the value typed, not for the value just outside the range, so no number the user never typed is quoted.
                const why = whyNot(shape.apply(a, n), shape.own ?? [], where);
                const params = { n, why: why ? lowerFirst(why) : '', min: shape.min, max: shape.max };
                return n < shape.min ? plain(why ? 'cli.wizard.number.tooLowWhy' : 'cli.wizard.number.tooLow', params) : plain(why ? 'cli.wizard.number.tooHighWhy' : 'cli.wizard.number.tooHigh', params);
              }
              return excluded.has(n) ? plain('cli.wizard.bug.number', { n }) : undefined;
            },
          });
      const n = Number(raw.trim());
      const next = this.take(a, shape, n, String(n), where);
      if (next) return next;
      if (only) throw this.deadEnd(shape.message, []);
      excluded.add(n);
    }
  }

  private async text(a: Answers, shape: TextShape, where: Where): Promise<Answers> {
    const excluded = new Set<string>();
    for (;;) {
      const raw = await this.p.text({
        message: shape.message,
        initialValue: shape.initial,
        placeholder: shape.placeholder,
        validate: (v) => (excluded.has(v) ? plain('cli.wizard.bug.text') : shape.validate(v)),
      });
      const next = this.take(a, shape, raw, plain('cli.wizard.quoted', { text: raw }), where);
      if (next) return next;
      excluded.add(raw);
    }
  }

  /** Ask one field's question. A value `defaults` asks for (from pasted rules or a loaded file) that the question cannot take is named as dropped, never passed over in silence. */
  private async field(a: Answers, f: CliField, where: Where, defaults: Record<string, unknown> = {}, review = false, from: DroppedFrom = 'file'): Promise<Answers> {
    const shape = this.shapeField(f, a, where, defaults);
    const wanted = defaults[f.name];
    if (wanted !== undefined && !(f.name in kept(a, f))) {
      const reason =
        shape.kind === 'number'
          ? typeof wanted === 'number' && (wanted < shape.min || wanted > shape.max)
            ? ((wanted < shape.min ? shape.below : shape.above) ?? plain('cli.wizard.onlyRangeFits', { min: shape.min, max: shape.max }))
            : undefined
          : shape.kind === 'text'
            ? shape.validate(String(wanted))
            : shape.choices.find((c) => c.value === wanted)?.blocked;
      if (reason) {
        this.p.warn(plain(`cli.wizard.dropped.${from}`, { label: f.label, value: describeValue(f, wanted), reason: lowerFirst(reason) }));
        a = { ...a, dropped: [...(a.dropped ?? []), { field: f.name, value: wanted, from, reason }] };
      }
    }
    if (shape.kind === 'number') return this.number(a, shape, where);
    if (shape.kind === 'text') return this.text(a, shape, where);
    const r = await this.select(a, shape, where, review);
    return f.name === 'strength' && r.value === OTHER_BITS ? this.number(a, bitsShape(reqOf(a).targetBits), where) : r.answers;
  }

  // ------------------------------------------------------------ the first pass

  /** The questions in order: the typing mode, the rules, the options, the output; or, for a loaded file that stopped fitting, from its rules or its options on. */
  private async firstPass(start: Answers, from: 'mode' | 'rules' | 'options' = 'mode', defaults: Record<string, unknown> = {}): Promise<Answers> {
    let a = start;
    if (from === 'mode') a = (await this.select(a, modeShape(a, BEFORE_REVIEW), BEFORE_REVIEW)).answers;
    if (from !== 'options') a = await this.askRules(a, BEFORE_REVIEW, defaults);
    a = await this.askOptions(a, BEFORE_REVIEW, defaults);
    const change = (await this.select(a, outputHowShape(), BEFORE_REVIEW)).value;
    if (change) for (const f of fieldsIn('output')) a = await this.field(a, f, BEFORE_REVIEW);
    return a;
  }

  /** Where the site's rules come from, and then any rule to ask. */
  private async askRules(a: Answers, where: Where, defaults: Record<string, unknown> = {}): Promise<Answers> {
    const r = await this.select(a, rulesHowShape(a, where), where);
    if (r.value.kind === 'site') return r.answers;
    if (r.value.kind === 'paste') return this.paste(r.answers, where);
    return this.askEachRule({ ...r.answers, site: undefined, rules: {} }, where, defaults);
  }

  private async askEachRule(a: Answers, where: Where, defaults: Record<string, unknown>, from: DroppedFrom = 'file'): Promise<Answers> {
    for (const name of ruleOrder()) a = await this.field(a, fieldNamed(name)!, where, defaults, false, from);
    return a;
  }

  /** The site's rules from its sign-up form's wording. */
  private async paste(a: Answers, where: Where): Promise<Answers> {
    const text = await this.p.text({
      message: plain('cli.wizard.paste.question'),
      placeholder: plain('cli.wizard.paste.placeholder'),
      validate: (v) => {
        if (!v.trim()) return plain('cli.wizard.paste.empty');
        const tooLong = rulesTextLengthProblem(v); // refused whole, never cut
        if (tooLong) return tooLong;
        const read = parseRuleText(v);
        if (read.understood.length) return undefined;
        if (read.unsupported.length) return plain('cli.wizard.paste.nothingKept', { rules: read.unsupported.join('; ') });
        return plain('cli.wizard.paste.noRules');
      },
    });
    const parsed = parseRuleText(text);
    // What the text does not say stays as it was: the rules so far, or the Typical site's before any.
    const from = a.site || Object.keys(a.rules).length ? a : { ...a, site: defaultSite(), rules: {} };
    const values = valuesOf(fieldsIn('rules'), mergeParsedRules(reqOf(from), parsed).rules);
    this.p.info(plain('cli.wizard.paste.readAs', { rules: parsed.understood.join('; ') }));
    // What the text says that the tool cannot keep is dropped, and said, never applied cut down.
    if (parsed.unsupported.length) this.p.warn(plain('cli.wizard.paste.dropped', { n: parsed.unsupported.length, rules: parsed.unsupported.join('; ') }));
    const next: Answers = { ...a, site: undefined, rules: values };
    const why = whyNot(next, [], where);
    if (why === undefined) return next;
    this.p.warn(plain('cli.wizard.paste.notTogether', { why }));
    return this.askEachRule({ ...a, site: undefined, rules: {} }, where, values, 'paste');
  }

  private async askOptions(a: Answers, where: Where, defaults: Record<string, unknown> = {}): Promise<Answers> {
    const r = await this.select(a, optionsHowShape(a, where), where);
    let x = r.answers;
    if (r.value === 'preset') return x;
    const unused = unusedOptions(x);
    for (const f of fieldsIn('options')) if (!unused.has(f.name)) x = await this.field(x, f, where, defaults);
    return x;
  }

  // ------------------------------------------------------------ a loaded file

  /** A loaded file's answers, asked again from the first stage at which they stop fitting. */
  private async repair(a: Answers): Promise<Answers> {
    const problems = problemsWith(a);
    if (!problems.length) return a;
    const rulesAlone: Answers = { ...a, options: undefined };
    const stage = problemsWith(rulesAlone).length ? 'rules' : 'options';
    const e = explainProblem(problems[0]!, reqOf(a), referIn(reviewLines(a)));
    this.p.warn(plain(`cli.wizard.repair.${stage}`, { file: this.opts.file, problem: e.title }));
    const defaults = stage === 'rules' ? { ...rulesOf(a), ...optionsSet(a) } : optionsSet(a);
    return this.firstPass(stage === 'rules' ? { ...rulesAlone, site: undefined, rules: {} } : rulesAlone, stage, defaults);
  }

  // ------------------------------------------------------------ review

  private show(a: Answers, lines: ReviewLine[]) {
    const width = this.p.noteWidth;
    const body = formatReview(lines, width);
    const req = reqOf(a);
    const refer = referIn(lines);
    const sample = this.sample(a, refer);
    const lead = (id: string) => `${plain(`cli.review.lead.${id}`)} `;
    const warn = (title: string, fix: string) => body.push('', ...hang(lead('warning'), title, width), ...hang('  ', fix, width));
    // No sentence can be drawn for these answers: not a contradiction, since tep draws the nearest and fits it.
    // When even the nearest cannot be fitted, the problem below says so and what to change instead.
    for (const problem of sample.ok ? drawProblems(req) : []) {
      const e = explainProblem(problem, req, refer);
      warn(plain('cli.review.noDraw', { problem: e.title }), e.fix);
    }
    for (const w of warningsOf(req)) {
      const e = explainWarning(w, req, refer);
      warn(e.title, e.fix);
    }
    for (const d of a.dropped ?? []) {
      const f = fieldNamed(d.field)!;
      if (valueIn(a, f) !== d.value) body.push('', ...hang(lead('dropped'), plain(`cli.review.dropped.${d.from}`, { label: f.label, value: describeValue(f, d.value), reason: lowerFirst(d.reason) }), width));
    }
    // The hint goes under the sample's password, its lead ending where the sample's does.
    const sampleLead = lead('sample');
    const hintLead = lead('hint');
    if (sample.ok) body.push('', ...hang(sampleLead, `${sample.password}   ${sample.badges}`, width), ...hang(hintLead.padStart(sampleLead.length + hintLead.length), sample.hint, width));
    else {
      // Why no password can be made, and the lines to change.
      body.push('', ...hang(lead('problem'), plain('cli.review.noPasswords', { problem: sample.error }), width));
      if (sample.fixes.length) body.push(...hang('  ', fitFixesIntro(), width), ...sample.fixes.flatMap((l) => hang('    ', l, width)));
    }
    this.p.note(body.join('\n'), plain('cli.review.title', { file: this.opts.file }));
  }

  /** The last failure worked out, so the review redrawn, and saving, do not try every fix again. */
  private failed?: { key: string; failed: Failed };

  /** One password from these answers, made the way tep g makes them; or why none can be, with the fixes tried and found to work. */
  private sample(a: Answers, refer: Refer): Sampled {
    const req = { ...reqOf(a), count: 1 };
    const sentenceOptions = { ...defaultSentenceOptions(), ...(a.sentence as Partial<SentenceOptions>) };
    const inputs = inputsFor({ req, sentence: '', sentenceOptions, mappingSettings: a.swaps ?? DEFAULT_MAPPING_SETTINGS });
    const key = JSON.stringify(inputs);
    if (this.failed?.key === key) return this.failed.failed;
    const outcome = runInputs(inputs);
    if (!outcome.ok) {
      // The wizard does not ask the fitting options, so it offers only changes to the lines it shows.
      const failed: Failed = { ok: false, error: outcome.error, fixes: outcome.unexpected ? [] : fitFixLines(fitFixes(inputs, { sentenceOptions: false }), refer) };
      this.failed = { key, failed };
      return failed;
    }
    const [s] = presentSuggestions(outcome.suggestions, a.typingMode ?? defaultTypingMode(), (a.output.sort as SortOrder | undefined) ?? defaultSort());
    return { ok: true, password: s!.password, hint: s!.hint, badges: badges(scoreReadings(s!), PLAIN) };
  }

  private async review(start: Answers): Promise<WizardResult> {
    let a = start;
    for (;;) {
      const lines = reviewLines(a);
      this.show(a, lines);
      let choice: string;
      try {
        choice = (
          await this.p.text({
            message: reviewPrompt(lines.length, this.p.noteWidth),
            validate: (v) => {
              const t = v.trim().toLowerCase();
              if (t === 's' || t === 'q') return undefined;
              if (/^\d+$/.test(t) && Number(t) >= 1 && Number(t) <= lines.length) return undefined;
              return plain('cli.review.badChoice', { count: lines.length });
            },
          })
        )
          .trim()
          .toLowerCase();
      } catch (e) {
        if (e instanceof Cancelled && e.key === 'escape') return { kind: 'quit' }; // Esc means back: out of the review, nothing written
        throw e;
      }
      if (choice === 'q') return { kind: 'quit' };
      if (choice === 's') {
        const why = whyNot(a, [], whereIn(lines));
        if (why !== undefined) {
          // Every question kept this from happening; if it did, saving it would write a contradiction.
          this.p.error(plain('cli.wizard.bug.save', { why, issues: ISSUES }));
          continue;
        }
        // A file tep g makes no passwords from is not worth writing: the review has said why, and which lines to change.
        const sample = this.sample(a, referIn(lines));
        if (!sample.ok) {
          this.p.error(plain(sample.fixes.length ? 'cli.review.notSavedFixes' : 'cli.review.notSaved'));
          continue;
        }
        if (this.opts.confirmSave && !(await this.opts.confirmSave())) continue;
        return { kind: 'save', answers: a };
      }
      try {
        a = await this.edit(a, lines.find((l) => l.n === Number(choice))!, lines);
      } catch (e) {
        if (!(e instanceof Cancelled) || e.key !== 'escape') throw e;
        this.p.info(plain('cli.review.back', { line: choice })); // Esc means back; Ctrl+C would have stopped
      }
    }
  }

  /** Change one review line: its question again, shaped by every other line. */
  private async edit(a: Answers, line: ReviewLine, lines: ReviewLine[]): Promise<Answers> {
    const where = whereIn(lines);
    const blocked = <T>(shape: SelectShape<T>, current: unknown) => {
      const others = shape.choices.filter((c) => c.value !== current);
      return others.length > 0 && others.every((c) => c.blocked) ? others[0]!.blocked : undefined;
    };
    /** The line stays as it is, with why. */
    const holdIt = (reason: string) => {
      this.p.warn(plain('cli.review.held', { line: line.n, reason }));
      return a;
    };

    if (line.edit === 'mode') {
      const shape = modeShape(a, where);
      const why = blocked(shape, a.typingMode ?? defaultTypingMode());
      if (why) return holdIt(why);
      let next = (await this.select(a, shape, where, true)).answers;
      if (typeof next.options === 'object' && next.typingMode !== a.typingMode) {
        const presetShape = optionsHowShape(next, where, true);
        const preset = presetShape.choices.find((c) => c.value === 'preset')!;
        if (preset.blocked) this.p.info(plain('cli.review.presetBlocked', { mode: modeLabel(next.typingMode!), why: lowerFirst(preset.blocked) }));
        else if (await this.p.confirm({ message: plain('cli.review.takePreset', { mode: modeLabel(next.typingMode!) }), initialValue: false })) {
          next = presetShape.apply(next, 'preset');
        }
      }
      return next;
    }
    if (line.edit === 'rules-how') {
      const r = await this.select(a, rulesHowShape(a, where), where, true);
      return r.value.kind === 'paste' ? this.paste(r.answers, where) : r.answers;
    }
    if (line.edit === 'options-how') return (await this.select(a, optionsHowShape(a, where, true), where, true)).answers;
    const shape = this.shapeField(line.edit, a, where);
    // A line whose value cannot change is held, with why, instead of asked.
    let why: string | undefined;
    if (shape.kind === 'select') why = blocked(shape, shape.initial);
    else if (shape.kind === 'number' && shape.min === shape.max) why = shape.above ?? shape.below ?? plain('cli.review.nothingElse');
    return why ? holdIt(why) : this.field(a, line.edit, where, {}, true);
  }
}

/** The command to run once a file is saved. */
export const runHint = (file: string) => (file === 'tep.yml' ? 'tep g' : `tep g -c ${file}`);

