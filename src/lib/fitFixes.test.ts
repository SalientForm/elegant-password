import { describe, expect, it } from 'vitest';
import { runInputs, type GenerateInputs } from './engine';
import { describeFix, FIT_FIX_TRIALS, FIT_FIXES_MAX_TRIALS, fitFixes, type FitFix } from './fitFixes';
import { defaultSentenceOptions } from './fromSentence';
import { defaultRequirements, type Requirements } from './generate';
import { profileValues } from './modeProfiles';
import { builtInMappings } from './swaps';
import { limits } from './catalog';

/** 4 uppercase letters and 4 digits fit in 10 characters on paper; even the nearest sentence, compressed, makes 11. */
const base = { ...defaultRequirements(), minLength: 8, maxLength: 10, minUppercase: 4, minDigits: 4, minSymbols: 0, allowSpaces: false };
const tight: GenerateInputs = { req: { ...base, ...profileValues('ten-finger', base) }, sentenceOptions: defaultSentenceOptions(), mappings: [], sentence: null };

const applied = (inputs: GenerateInputs, fix: FitFix): GenerateInputs =>
  fix.kind === 'req' ? { ...inputs, req: { ...inputs.req, [fix.key]: fix.value } as Requirements } : { ...inputs, sentenceOptions: { ...inputs.sentenceOptions, [fix.key]: fix.value } };

describe('fitFixes', () => {
  it('finds single changes that make passwords where none could be made, options before rules, each one tried', () => {
    expect(runInputs(tight).ok).toBe(false);
    const fixes = fitFixes(tight);
    expect(fixes).toContainEqual({ kind: 'req', key: 'separator', value: '' });
    expect(fixes).toContainEqual({ kind: 'req', key: 'maxLength', value: 11 }); // the lowest maximum that works
    const firstRule = fixes.findIndex((f) => f.kind === 'req' && ['maxLength', 'minLength', 'minUppercase', 'minDigits', 'minSymbols', 'minLowercase'].includes(f.key));
    expect(fixes.slice(firstRule).every((f) => f.kind === 'req' && f.key.startsWith('m'))).toBe(true);
    for (const fix of fixes) expect(runInputs(applied(tight, fix)).ok, JSON.stringify(fix)).toBe(true);
  });

  it('leaves the fitting options out when asked (tep config does not ask them)', () => {
    expect(fitFixes(tight, { sentenceOptions: false }).every((f) => f.kind === 'req')).toBe(true);
  });

  it('stops when its tries are spent, with what it has found: counted, never timed', () => {
    expect(fitFixes(tight, { maxTrials: 0 })).toEqual([]);
    const counted = (maxTrials?: number) => {
      let calls = 0;
      const fixes = fitFixes(tight, { maxTrials, engine: (inputs, rng) => (calls++, runInputs(inputs, rng)) });
      return { calls, fixes };
    };
    const whole = counted();
    expect(whole.calls).toBeLessThanOrEqual(FIT_FIXES_MAX_TRIALS);
    expect(whole.fixes).toEqual(fitFixes(tight));
    // Cut short after the first fix is confirmed: that fix, and no try more.
    const first = whole.fixes[0]!;
    const until = (() => {
      for (let n = 1; ; n++) if (counted(n).fixes.length) return n;
    })();
    expect(counted(until)).toEqual({ calls: until, fixes: [first] });
    expect(until).toBeGreaterThanOrEqual(FIT_FIX_TRIALS);
  });

  it('finds the same fixes however slow the machine is (item 19: a one-second clock cut the search short under load)', () => {
    const narrow: GenerateInputs = { req: { ...defaultRequirements(), minLength: 1, maxLength: 1, minUppercase: 0, minDigits: 0, minSymbols: 0 }, sentenceOptions: defaultSentenceOptions(), mappings: builtInMappings(), sentence: null };
    expect(runInputs(narrow).ok).toBe(false);
    expect(fitFixes(narrow).map(describeFix)).toEqual(['raise the maximum length to 3']);
    // A clock that has moved on by an hour each time it is read: however slow the machine, the search finds the same.
    const realNow = performance.now.bind(performance);
    let late = 0;
    performance.now = () => realNow() + (late += 3_600_000);
    try {
      expect(fitFixes(narrow).map(describeFix)).toEqual(['raise the maximum length to 3']);
    } finally {
      performance.now = realNow;
    }
  });

  it("offers the same fixes for the same inputs, every time (item 20: a fix that worked now and then was offered now and then)", () => {
    // "Turn glue on" makes passwords from this sentence only some of the time: it was offered in 32 searches of 40.
    const own: GenerateInputs = { req: { ...defaultRequirements(), minLength: 1, maxLength: 4 }, sentenceOptions: defaultSentenceOptions(), mappings: builtInMappings(), sentence: 'sleepy otters swim daily in big lakes' };
    expect(runInputs(own).ok).toBe(false);
    const first = fitFixes(own);
    expect(first.map(describeFix)).toContain('raise the maximum length to 5');
    for (let i = 0; i < 12; i++) expect(fitFixes(own)).toEqual(first);
    for (let i = 0; i < 3; i++) expect(fitFixes(tight)).toEqual(fitFixes(tight));
  }, 30_000); // about 20 whole searches: 3 s alone, more beside other suites

  it('tries a change the same way each time: the engine is handed a source that repeats for the same inputs', () => {
    const drawn: Record<string, number[]> = {};
    const engine = (inputs: GenerateInputs, rng: { uint32(): number }) => {
      (drawn[JSON.stringify([inputs.req, inputs.sentenceOptions])] ??= []).push(rng.uint32());
      return { ok: true };
    };
    fitFixes(tight, { engine });
    const again: typeof drawn = {};
    fitFixes(tight, { engine: (inputs, rng) => ((again[JSON.stringify([inputs.req, inputs.sentenceOptions])] ??= []).push(rng.uint32()), { ok: true }) });
    expect(again).toEqual(drawn);
    // Two trials of one change draw differently, and so do two changes.
    const firsts = Object.values(drawn).map((numbers) => numbers[0]);
    expect(Object.values(drawn).every((numbers) => numbers.length === FIT_FIX_TRIALS && new Set(numbers).size === FIT_FIX_TRIALS)).toBe(true);
    expect(new Set(firsts).size).toBe(firsts.length);
  });

  it('spends on fitting, over all its tries, what one batch may: a long sentence under rules nothing meets does not take a budget per try', () => {
    // 48 words into 6 to 16 characters with a lowercase letter the initials leave no room for: each try alone could
    // spend most of a batch's budget (the search ran 12 s once its clock was gone). The tries share one allowance,
    // and once it is spent the rest make nothing.
    const sixteen = 'sleepy otters swimming daily around bigger lakes without getting tired because swimming makes otters happier';
    const req = { ...defaultRequirements(), minLength: 6, maxLength: 16, minUppercase: 2, minLowercase: 1, minDigits: 1, minSymbols: 2, allowedSymbols: '-', separator: '-', twists: 1, initials: 3 };
    const inputs: GenerateInputs = { req, sentenceOptions: { ...defaultSentenceOptions(), shrinkFrom: 7 }, mappings: builtInMappings(), sentence: `${sixteen} ${sixteen} ${sixteen}` };
    expect(limits().fitFixesWork).toBe(limits().fitBudget);
    const search = () => {
      let least = Infinity;
      const fixes = fitFixes(inputs, {
        engine: (tried, rng, work) => {
          const outcome = runInputs(tried, rng, work);
          least = Math.min(least, work.left);
          return outcome;
        },
      });
      return { fixes, least };
    };
    const first = search();
    // Spent, and little more: the try in hand when it ran out ends on its last step.
    expect(first.least).toBeLessThanOrEqual(0);
    expect(first.least).toBeGreaterThan(-0.25 * limits().fitFixesWork);
    for (const fix of first.fixes) expect(runInputs(applied(inputs, fix)).ok, describeFix(fix)).toBe(true);
    expect(search()).toEqual(first);
  });

  it('words each fix to follow "Any one of these makes passwords:"', () => {
    expect(describeFix({ kind: 'req', key: 'maxLength', value: 11 })).toBe('raise the maximum length to 11');
    expect(describeFix({ kind: 'req', key: 'separator', value: '' })).toBe('set the separator to none');
    expect(describeFix({ kind: 'req', key: 'minUppercase', value: 3 })).toBe('require at most 3 uppercase letters');
    expect(describeFix({ kind: 'req', key: 'minDigits', value: 0 })).toBe('require no digits');
    expect(describeFix({ kind: 'req', key: 'shorthand', value: 2 })).toBe('use 2 two-letter words');
    expect(describeFix({ kind: 'req', key: 'glue', value: true })).toBe('turn glue on');
    expect(describeFix({ kind: 'sentence', key: 'shrink', value: 'ends' })).toBe('shrink long words to their first and last letters');
  });
});
