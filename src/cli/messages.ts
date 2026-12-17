// Every contradiction and warning, worded for the command line: what is
// wrong, the values involved and where each came from, and how to fix it,
// with the flag or key to change and, where the engine can tell, the value
// that would work ("raise the maximum length to 14 or more"). The facts
// come from the shared core (drawProblems, warningsOf); only the words are
// the CLI's. Pure, so the Fun page's CLI prompt shows real ones.

import { drawProblems, type Problem, type TargetWarning } from '../lib/consistency';
import { runInputs } from '../lib/engine';
import { describeFix, type FitFix } from '../lib/fitFixes';
import { plan, type Requirements } from '../lib/generate';
import { inputsFor } from '../lib/pipeline';
import { joinList, plain } from '../lib/messages';
import { asSentence, capitalise, lowerFirst } from '../lib/text';
import { allowedSymbolSet, countWords } from '../lib/validation';
import { CliError, EXIT } from './errors';
import { describeValue, cliFields, reqField, type CliField, type ConfigField } from './fields';
import { describeSource, howToChange, type Resolved, type Source } from './resolve';
import { limits } from '../lib/catalog';

export interface Explained {
  /** What is wrong, in one sentence. */
  title: string;
  /** Each value involved and where it came from. */
  values: string[];
  /** How to fix it. */
  fix: string;
}

/** How a message refers to a setting: where its value came from, which also says how to change it. */
export type Refer = (f: CliField) => Source;

const drawable = (req: Requirements) => drawProblems(req).length === 0;

/**
 * The smallest number from `lo` to `hi` that works, or the largest when `largest`, found by halving: what works is
 * taken to run unbroken to the far end (to `hi`, or down to `lo`). Undefined when not even the far end works.
 */
export function bound(lo: number, hi: number, works: (n: number) => boolean, largest = false): number | undefined {
  if (lo > hi || !works(largest ? lo : hi)) return undefined;
  while (lo < hi) {
    const mid = (lo + hi + (largest ? 1 : 0)) >> 1;
    if (works(mid) === largest) lo = largest ? mid : mid + 1;
    else hi = largest ? mid - 1 : mid;
  }
  return lo;
}

/** The smallest maximum length above the current one at which the requirements work (by default: a sentence can be drawn), holding the rest; undefined when none does. */
export const smallestWorkingMax = (req: Requirements, ok = drawable) => bound(req.maxLength + 1, limits().maxLength, (maxLength) => ok({ ...req, maxLength }));

/** The largest minimum length below the current one at which the requirements work (by default: a sentence can be drawn); undefined when none does. */
export const largestWorkingMin = (req: Requirements, ok = drawable) => bound(limits().minLength, req.minLength - 1, (minLength) => ok({ ...req, minLength }), true);

/** The largest value below the current one of a count field at which the requirements work; undefined when none does. */
export function largestWorkingCount(req: Requirements, key: 'minUppercase' | 'minLowercase' | 'minDigits' | 'minSymbols' | 'initials' | 'shorthand' | 'madeUp'): number | undefined {
  for (let n = req[key] - 1; n >= 0; n--) if (drawable({ ...req, [key]: n })) return n;
  return undefined;
}

/** The smallest maximum length at which the strength target is reached, holding the rest; undefined when none reaches it. */
export const smallestMaxForTarget = (req: Requirements) =>
  bound(Math.max(req.minLength, req.maxLength + 1), limits().maxLength, (maxLength) => drawable({ ...req, maxLength }) && plan({ ...req, maxLength }).plan.meetsTarget);

function valueLine(req: Requirements, f: CliField, refer: Refer): string {
  return plain('cli.explained.value', { label: f.label, value: describeValue(f, f.target.kind === 'req' ? req[f.target.key] : undefined), source: describeSource(refer(f)) });
}

/**
 * A fix for what stops the tool drawing a sentence: the values that would let it draw one that fits the rules
 * exactly, which can be further than what makes passwords (the nearest sentence is drawn and fitted all the same).
 */
const toDrawExactly = (fix: string) => plain('cli.fix.toDrawExactly', { fix: lowerFirst(fix) });

/**
 * A contradiction in full. `makes`, when given, says whether requirements make passwords with the inputs at hand
 * (the engine, tried on the sentence and options in force): a way out of a minimum above the maximum is offered when
 * it makes passwords, which a drawn sentence fitted to it can do where no sentence is drawn exactly. Without it, a way
 * out must let a sentence be drawn.
 */
export function explainProblem(problem: Problem, req: Requirements, refer: Refer, makes?: (req: Requirements) => boolean): Explained {
  const F = (key: keyof Requirements) => reqField(key)!;
  const change = (key: keyof Requirements) => howToChange(F(key), refer(F(key)));
  const values = (...keys: (keyof Requirements)[]) => keys.filter((k) => reqField(k)).map((k) => valueLine(req, F(k), refer));
  const counts = (['minUppercase', 'minLowercase', 'minDigits', 'minSymbols'] as const).filter((k) => req[k] > 0);
  /** The required characters as a phrase: "2 uppercase letters and 1 digit". */
  const required = () => joinList(counts.map((k) => countWords(k, 'count', req[k])));
  // The ways out, each a list of one, or of none when there is no value to offer.
  const raiseMax = (to: number | undefined) => (to === undefined ? [] : [plain('cli.fix.raiseMax', { to, change: change('maxLength') })]);
  const lowerMin = (to: number | undefined) => (to === undefined ? [] : [plain('cli.fix.lowerMin', { to, change: change('minLength') })]);
  const atMost = (k: (typeof counts)[number], n = largestWorkingCount(req, k)) => (n === undefined ? [] : [plain('cli.fix.atMost', { count: countWords(k, 'count', n), change: change(k) })]);
  /** Each way, joined with "or", as a sentence. */
  const ways = (list: readonly string[]) => plain('cli.fix.ways', { ways: list });

  switch (problem.code) {
    case 'min-above-max': {
      // Each way out is checked before it is offered: a minimum lowered to a maximum nothing fits is no way out.
      const works = makes ?? drawable;
      const out = [
        ...lowerMin(works({ ...req, minLength: req.maxLength }) ? req.maxLength : largestWorkingMin({ ...req, minLength: req.maxLength }, works)),
        ...raiseMax(works({ ...req, maxLength: req.minLength }) ? req.minLength : smallestWorkingMax({ ...req, maxLength: req.minLength }, works)),
      ];
      return {
        title: plain('cli.problem.minAboveMax', { min: req.minLength, max: req.maxLength }),
        values: values('minLength', 'maxLength'),
        fix: out.length ? capitalise(out.length === 2 ? plain('cli.fix.either', { first: out[0]!, second: out[1]! }) : ways(out)) : plain('cli.fix.widenBoth', { min: change('minLength'), max: change('maxLength') }),
      };
    }
    case 'counts-exceed-max': {
      const sum = counts.reduce((n, k) => n + req[k], 0);
      return {
        title: plain('cli.problem.countsExceedMax', { required: required(), sum, max: req.maxLength }),
        values: values('maxLength', ...counts),
        fix: plain('cli.fix.requireFewer', { raise: capitalise(raiseMax(sum)[0]!), fields: counts.map((k) => plain('cli.fix.field', { label: F(k).label, change: change(k) })) }),
      };
    }
    case 'symbols-none-allowed':
      return {
        title: plain(req.allowedSymbols ? 'cli.problem.symbolsNoneAllowedListed' : 'cli.problem.symbolsNoneAllowed', { n: req.minSymbols, symbols: req.allowedSymbols }),
        values: values('minSymbols', 'allowedSymbols'),
        fix: plain('cli.fix.listSymbols', { allowed: change('allowedSymbols'), min: change('minSymbols') }),
      };
    case 'separator-not-allowed': {
      const allowed = allowedSymbolSet(req);
      const space = req.separator === ' ';
      return {
        title: space
          ? plain('cli.problem.separatorSpace')
          : plain(allowed.length ? 'cli.problem.separatorNotAllowed' : 'cli.problem.separatorNoneAllowed', { separator: req.separator, symbols: allowed.join('') }),
        values: values('separator', space ? 'allowSpaces' : 'allowedSymbols'),
        fix: plain('cli.fix.separatorAuto', {
          change: change('separator'),
          or: space ? plain('cli.fix.allowSpaces', { change: change('allowSpaces') }) : plain('cli.fix.allowSeparator', { separator: req.separator, change: change('allowedSymbols') }),
        }),
      };
    }
    case 'separator-invalid':
      return {
        title: problem.message,
        values: values('separator'),
        fix: plain('cli.fix.separatorInvalid', { change: change('separator') }),
      };
    case 'no-fit': {
      // The required characters take room too: they are named when they are part of the squeeze, with a way to require fewer.
      const out = [...raiseMax(smallestWorkingMax(req)), ...lowerMin(largestWorkingMin(req)), ...counts.flatMap((k) => atMost(k))];
      return {
        title: plain(counts.length ? 'cli.problem.noFitWith' : 'cli.problem.noFit', { min: req.minLength, max: req.maxLength, required: counts.length ? required() : '' }),
        values: values('minLength', 'maxLength', ...counts),
        fix: toDrawExactly(out.length ? ways(out) : plain('cli.fix.widen')),
      };
    }
    case 'too-few-letters': {
      const shapes = (['initials', 'shorthand', 'madeUp'] as const).filter((k) => req[k] > 0);
      const out = [...raiseMax(smallestWorkingMax(req)), ...atMost('minUppercase'), ...atMost('minLowercase'), ...shapes.map((k) => plain('cli.fix.useFewer', { label: F(k).label, change: change(k) }))];
      const params = { min: req.minLength, max: req.maxLength, letters: req.minUppercase + req.minLowercase, capitals: req.minUppercase, lowercase: req.minLowercase };
      return {
        title: plain(req.minLowercase > 0 ? 'cli.problem.tooFewLetters' : 'cli.problem.tooFewCapitals', params),
        values: values('minUppercase', ...(req.minLowercase > 0 ? (['minLowercase'] as const) : []), 'maxLength', ...shapes),
        fix: toDrawExactly(ways(out)),
      };
    }
    case 'no-closing':
      return {
        title: plain('cli.problem.noClosing', { n: req.minSymbols, separator: (req.separator === 'auto' ? allowedSymbolSet(req)[0] : req.separator) ?? '' }),
        values: values('minSymbols', 'allowedSymbols', 'separator'),
        fix: toDrawExactly(
          atMost('minSymbols').map((way) => plain('cli.fix.noClosingOr', { allowed: change('allowedSymbols'), separator: change('separator'), way }))[0] ??
            plain('cli.fix.noClosing', { allowed: change('allowedSymbols'), separator: change('separator') }),
        ),
      };
    case 'range':
    case 'rules':
    default: {
      const f = problem.fields.map((k) => reqField(k)).filter((x): x is ConfigField => !!x);
      return {
        title: problem.message,
        values: f.map((x) => valueLine(req, x, refer)),
        fix: f.length ? plain('cli.fix.change', { changes: f.map((x) => howToChange(x, refer(x))) }) : plain('cli.fix.changeNamed'),
      };
    }
  }
}

/** The unreachable-target warning in full. A maximum the site's own rules set (a preset, or the pasted wording) is not offered for raising: a longer password would be refused. */
export function explainWarning(w: TargetWarning, req: Requirements, refer: Refer): Explained {
  const strength = reqField('targetBits')!;
  const maxLength = reqField('maxLength')!;
  const maxSource = refer(maxLength);
  const sitesRule = maxSource.kind === 'site' || maxSource.kind === 'rules-text';
  const reach = sitesRule ? undefined : smallestMaxForTarget(req);
  const lower = plain('cli.fix.lowerTarget', { change: howToChange(strength, refer(strength)) });
  return {
    // The bits to one decimal place, as the table shows them.
    title: plain('cli.warning.targetOutOfReach', { target: describeValue(strength, w.target), bits: w.reached.toFixed(1) }),
    values: [valueLine(req, strength, refer), valueLine(req, maxLength, refer)],
    fix: reach !== undefined
      ? plain('cli.fix.reachWith', { reach, change: howToChange(maxLength, maxSource), lower })
      : sitesRule
        ? plain('cli.fix.lowerSitesRule', { lower: capitalise(lower), max: req.maxLength })
        : asSentence(capitalise(lower)),
  };
}

/** Lines for printing: the title, then each value and the fix, indented. */
export function renderExplained(e: Explained, indent = '  '): string[] {
  return [e.title, ...e.values.map((v) => `${indent}${v}`), `${indent}${plain('cli.explained.fix', { fix: e.fix })}`];
}

/** Each problem with its values, their sources and a fix, numbered when there are several. */
function explainedLines(problems: Problem[], r: Resolved): string[] {
  const refer: Refer = (f) => r.sources[f.name]!;
  // Whether requirements make passwords from these settings' sentence and options: twice, as drawing and fitting are random.
  const makes = (req: Requirements) => {
    const trial = () => runInputs({ ...inputsFor(r.generation), req: { ...req, count: 1 } }).ok;
    return trial() && trial();
  };
  const details = problems.flatMap((p, i) => {
    const [title, ...rest] = renderExplained(explainProblem(p, r.generation.req, refer, makes), '     ');
    return [problems.length > 1 ? plain('cli.explained.numbered', { n: i + 1, title: title! }) : title!, ...rest, ''];
  });
  details.pop();
  return details;
}

/** Every contradiction in resolved settings, as one error: each problem with its values, their sources and a fix. */
export function contradictionError(problems: Problem[], r: Resolved): CliError {
  return new CliError(
    EXIT.contradiction,
    plain('cli.problem.contradiction', { n: problems.length }),
    explainedLines(problems, r),
  );
}

/** Settings that agree but that no sentence tep draws fits: not a contradiction, since the nearest is drawn and fitted. A warning's lines, with each problem's values, sources and fixes. */
export function drawingWarning(problems: Problem[], r: Resolved): string[] {
  return [plain('cli.problem.drawing'), ...explainedLines(problems, r)];
}

/** The setting a fit fix changes. */
export const fixField = (fix: FitFix): CliField | undefined =>
  fix.kind === 'req' ? reqField(fix.key) : cliFields().find((f) => f.target.kind === 'sentence' && f.target.key === fix.key);

/**
 * The ways to make passwords where none could be made (lib/fitFixes.ts),
 * one per line, each with where to change it: "set the separator to none
 * (line 11)". Empty when there are none.
 */
export function fitFixLines(fixes: readonly FitFix[], refer: Refer): string[] {
  return fixes.flatMap((fix) => {
    const f = fixField(fix);
    return f ? [plain('cli.fix.fitFix', { fix: capitalise(describeFix(fix)), change: howToChange(f, refer(f)) })] : [];
  });
}

/** What introduces the fix lines. */
export const fitFixesIntro = () => plain('cli.fix.fitFixesIntro');
