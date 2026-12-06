import { describe, expect, it } from 'vitest';
import { runInputs, type GenerateInputs } from './engine';
import { describeFix, fitFixes, type FitFix } from './fitFixes';
import { DEFAULT_SENTENCE_OPTIONS } from './fromSentence';
import { DEFAULT_REQUIREMENTS, type Requirements } from './generate';
import { profileValues } from './modeProfiles';

/** 4 uppercase letters and 4 digits fit in 10 characters on paper; even the nearest sentence, compressed, makes 11. */
const base = { ...DEFAULT_REQUIREMENTS, minLength: 8, maxLength: 10, minUppercase: 4, minDigits: 4, minSymbols: 0, allowSpaces: false };
const tight: GenerateInputs = { req: { ...base, ...profileValues('ten-finger', base) }, sentenceOptions: DEFAULT_SENTENCE_OPTIONS, mappings: [], sentence: null };

const applied = (inputs: GenerateInputs, fix: FitFix): GenerateInputs =>
  fix.kind === 'req' ? { ...inputs, req: { ...inputs.req, [fix.key]: fix.value } as Requirements } : { ...inputs, sentenceOptions: { ...inputs.sentenceOptions, [fix.key]: fix.value } };

describe('fitFixes', () => {
  it('finds single changes that make passwords where none could be made, options before rules, each one tried', () => {
    expect(runInputs(tight).ok).toBe(false);
    const fixes = fitFixes(tight, { budgetMs: 60_000 }); // which fixes, not how fast: a loaded machine would cut the search short
    expect(fixes).toContainEqual({ kind: 'req', key: 'separator', value: '' });
    expect(fixes).toContainEqual({ kind: 'req', key: 'maxLength', value: 11 }); // the lowest maximum that works
    const firstRule = fixes.findIndex((f) => f.kind === 'req' && ['maxLength', 'minLength', 'minUppercase', 'minDigits', 'minSymbols', 'minLowercase'].includes(f.key));
    expect(fixes.slice(firstRule).every((f) => f.kind === 'req' && f.key.startsWith('m'))).toBe(true);
    for (const fix of fixes) expect(runInputs(applied(tight, fix)).ok, JSON.stringify(fix)).toBe(true);
  });

  it('leaves the fitting options out when asked (tep config does not ask them)', () => {
    expect(fitFixes(tight, { sentenceOptions: false }).every((f) => f.kind === 'req')).toBe(true);
  });

  it('stops at its time budget with what it has found', () => {
    expect(fitFixes(tight, { budgetMs: 0 })).toEqual([]);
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
