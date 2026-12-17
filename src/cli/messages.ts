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
import { capitalise, lowerFirst, plural, wordList } from '../lib/text';
import { allowedSymbolSet } from '../lib/validation';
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
  return `${f.label}: ${describeValue(f, f.target.kind === 'req' ? req[f.target.key] : undefined)} (from ${describeSource(refer(f))})`;
}

/**
 * A fix for what stops the tool drawing a sentence: the values that would let it draw one that fits the rules
 * exactly, which can be further than what makes passwords (the nearest sentence is drawn and fitted all the same).
 */
const toDrawExactly = (fix: string) => `To draw a sentence that fits exactly, ${lowerFirst(fix)}`;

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
  const one = (k: (typeof counts)[number]) => F(k).label.replace(/^required /, '').replace(/s$/, '');
  const required = () => wordList(counts.map((k) => plural(req[k], one(k))), 'and');
  // The ways out, each a list of one, or of none when there is no value to offer.
  const raiseMax = (to: number | undefined) => (to === undefined ? [] : [`raise the maximum length to ${to} or more (${change('maxLength')})`]);
  const lowerMin = (to: number | undefined) => (to === undefined ? [] : [`lower the minimum length to ${to} or less (${change('minLength')})`]);
  const atMost = (k: (typeof counts)[number], n = largestWorkingCount(req, k)) => (n === undefined ? [] : [`require at most ${plural(n, one(k))} (${change(k)})`]);
  const symbolsRequired = `${req.minSymbols === 1 ? 'A symbol is' : `${req.minSymbols} symbols are`} required`;

  switch (problem.code) {
    case 'min-above-max': {
      // Each way out is checked before it is offered: a minimum lowered to a maximum nothing fits is no way out.
      const works = makes ?? drawable;
      const ways = [
        ...lowerMin(works({ ...req, minLength: req.maxLength }) ? req.maxLength : largestWorkingMin({ ...req, minLength: req.maxLength }, works)),
        ...raiseMax(works({ ...req, maxLength: req.minLength }) ? req.minLength : smallestWorkingMax({ ...req, maxLength: req.minLength }, works)),
      ];
      return {
        title: `The minimum length (${req.minLength}) is above the maximum length (${req.maxLength}).`,
        values: values('minLength', 'maxLength'),
        fix: ways.length ? `${capitalise(ways.length === 2 ? `${ways[0]}, or ${ways[1]}` : wordList(ways))}.` : `Widen the length range (${change('minLength')}, ${change('maxLength')}).`,
      };
    }
    case 'counts-exceed-max': {
      const sum = counts.reduce((n, k) => n + req[k], 0);
      return {
        title: `${required()} need at least ${sum} characters, more than the maximum length of ${req.maxLength}.`,
        values: values('maxLength', ...counts),
        fix: `${capitalise(raiseMax(sum)[0]!)}, or require fewer: ${wordList(counts.map((k) => `${F(k).label} (${change(k)})`))}.`,
      };
    }
    case 'symbols-none-allowed':
      return {
        title: `${symbolsRequired}, but no symbols are allowed${req.allowedSymbols ? ` (none of "${req.allowedSymbols}" is a keyboard symbol)` : ''}.`,
        values: values('minSymbols', 'allowedSymbols'),
        fix: `List the symbols the site accepts (${change('allowedSymbols')}), such as "!@#$%", or require none (set ${change('minSymbols')} to 0).`,
      };
    case 'separator-not-allowed': {
      const allowed = allowedSymbolSet(req);
      const space = req.separator === ' ';
      return {
        title: space ? 'The separator is a space, but spaces are not allowed.' : `The separator is "${req.separator}", which is not one of the allowed symbols (${allowed.length ? `"${allowed.join('')}"` : 'none are allowed'}).`,
        values: values('separator', space ? 'allowSpaces' : 'allowedSymbols'),
        fix: `Set the separator to auto, which always picks one the rules allow (${change('separator')}), or ${space ? `allow spaces (${change('allowSpaces')})` : `allow "${req.separator}" (${change('allowedSymbols')})`}.`,
      };
    }
    case 'separator-invalid':
      return {
        title: problem.message,
        values: values('separator'),
        fix: `Set the separator to auto, space, none or one keyboard symbol (${change('separator')}).`,
      };
    case 'no-fit': {
      // The required characters take room too: they are named when they are part of the squeeze, with a way to require fewer.
      const ways = [...raiseMax(smallestWorkingMax(req)), ...lowerMin(largestWorkingMin(req)), ...counts.flatMap((k) => atMost(k))];
      return {
        title: `No made-up sentence fits between ${req.minLength} and ${req.maxLength} characters${counts.length ? ` with ${required()}` : ''}.`,
        values: values('minLength', 'maxLength', ...counts),
        fix: toDrawExactly(ways.length ? `${wordList(ways)}.` : 'Widen the length range.'),
      };
    }
    case 'too-few-letters': {
      const shapes = (['initials', 'shorthand', 'madeUp'] as const).filter((k) => req[k] > 0);
      const ways = [...raiseMax(smallestWorkingMax(req)), ...atMost('minUppercase'), ...atMost('minLowercase'), ...shapes.map((k) => `use fewer ${F(k).label} (${change(k)})`)];
      return {
        title:
          req.minLowercase > 0
            ? `No made-up sentence between ${req.minLength} and ${req.maxLength} characters has ${plural(req.minUppercase + req.minLowercase, 'letter')} for ${plural(req.minUppercase, 'capital')} and ${plural(req.minLowercase, 'lowercase letter')}.`
            : `No made-up sentence between ${req.minLength} and ${req.maxLength} characters has ${plural(req.minUppercase, 'letter')} to capitalise.`,
        values: values('minUppercase', ...(req.minLowercase > 0 ? (['minLowercase'] as const) : []), 'maxLength', ...shapes),
        fix: toDrawExactly(`${wordList(ways)}.`),
      };
    }
    case 'no-closing':
      return {
        title: `${symbolsRequired}, but the only allowed symbol is the separator "${req.separator === 'auto' ? allowedSymbolSet(req)[0] : req.separator}", and a password cannot end with its separator, so there is nothing to close it with.`,
        values: values('minSymbols', 'allowedSymbols', 'separator'),
        fix: toDrawExactly(`Allow another symbol (${change('allowedSymbols')}), choose another separator (${change('separator')})${atMost('minSymbols').map((way) => `, or ${way}`).join('')}.`),
      };
    case 'range':
    case 'rules':
    default: {
      const f = problem.fields.map((k) => reqField(k)).filter((x): x is ConfigField => !!x);
      return {
        title: problem.message,
        values: f.map((x) => valueLine(req, x, refer)),
        fix: f.length ? `Change ${wordList(f.map((x) => howToChange(x, refer(x))))}.` : 'Change the settings named above.',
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
  const lower = `lower the target (${howToChange(strength, refer(strength))})`;
  return {
    title: `The strength target, ${describeValue(strength, w.target)}, is out of reach: these rules allow at most ${w.reached.toFixed(1)} bits, so tep makes the strongest passwords they allow.`,
    values: [valueLine(req, strength, refer), valueLine(req, maxLength, refer)],
    fix: reach !== undefined
      ? `A maximum length of ${reach} would reach it (${howToChange(maxLength, maxSource)}), or ${lower}.`
      : sitesRule
        ? `${capitalise(lower)}; the maximum length of ${req.maxLength} is the site's own rule, so a longer password would be refused.`
        : `${capitalise(lower)}.`,
  };
}

/** Lines for printing: the title, then each value and the fix, indented. */
export function renderExplained(e: Explained, indent = '  '): string[] {
  return [e.title, ...e.values.map((v) => `${indent}${v}`), `${indent}Fix: ${e.fix}`];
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
    return [`${problems.length > 1 ? `${i + 1}. ` : ''}${title}`, ...rest, ''];
  });
  details.pop();
  return details;
}

/** Every contradiction in resolved settings, as one error: each problem with its values, their sources and a fix. */
export function contradictionError(problems: Problem[], r: Resolved): CliError {
  return new CliError(
    EXIT.contradiction,
    `these settings contradict each other${problems.length > 1 ? ` (${problems.length} problems)` : ''}, so no passwords were made:`,
    explainedLines(problems, r),
  );
}

/** Settings that agree but that no sentence tep draws fits: not a contradiction, since the nearest is drawn and fitted. A warning's lines, with each problem's values, sources and fixes. */
export function drawingWarning(problems: Problem[], r: Resolved): string[] {
  return ['no sentence tep draws fits these settings, so the nearest was drawn and fitted to them:', ...explainedLines(problems, r)];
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
    return f ? [`${capitalise(describeFix(fix))} (${howToChange(f, refer(f))}).`] : [];
  });
}

/** What introduces the fix lines. */
export const FIT_FIXES_INTRO = 'Any one of these makes passwords:';
