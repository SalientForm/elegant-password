import { describe, expect, it } from 'vitest';
import { inputsKey, runInputs, type GenerateInputs } from './engine';
import { DEFAULT_SENTENCE_OPTIONS } from './fromSentence';
import { DEFAULT_REQUIREMENTS, NEAREST_WARNING } from './generate';
import { easedText } from './ease';
import { isMadeUpNoun } from './grammar';
import { BUILT_IN_MAPPINGS } from './twists';

const inOrder = (from: string, word: string) => {
  let found = 0;
  for (const c of word) if (found < from.length && c === from[found]) found++;
  return found === from.length;
};

const base: GenerateInputs = { req: DEFAULT_REQUIREMENTS, sentence: null, sentenceOptions: DEFAULT_SENTENCE_OPTIONS, mappings: BUILT_IN_MAPPINGS };

describe('engine', () => {
  it('fits a drawn sentence and the user\'s own through the one engine, and returns plain data', () => {
    const g = runInputs(base);
    expect(g.ok && g.source === 'drawn' && g.suggestions.length === DEFAULT_REQUIREMENTS.count && !!g.plan && !!g.generated).toBe(true);
    const s = runInputs({ ...base, sentence: 'Sally eats sweets on Sundays' });
    expect(s.ok && s.source === 'own' && s.suggestions.length > 0 && s.plan === undefined && s.generated === undefined).toBe(true);
    expect(JSON.parse(JSON.stringify(g))).toEqual(g);
  });

  it('warns when no password from the user\'s own sentence reaches the target, with advice for a sentence of their own', () => {
    const short = runInputs({ ...base, req: { ...DEFAULT_REQUIREMENTS, targetBits: 200 }, sentence: 'Sally eats sweets on Sundays' });
    if (!short.ok) throw new Error(short.error);
    const best = Math.max(...short.suggestions.map((s) => s.bits));
    expect(short.warnings[0]).toBe(`Fitted to the rules and the fitting options, these passwords reach at most ${best.toFixed(1)} bits, below the 200-bit target. Use a longer sentence, shrink fewer words, or use fewer initials and two-letter words.`);
    const met = runInputs({ ...base, req: { ...DEFAULT_REQUIREMENTS, targetBits: 0 }, sentence: 'Sally eats sweets on Sundays' });
    expect(met.ok && met.warnings.some((w) => w.includes('-bit target'))).toBe(false);
  });

  it('turns requirement problems into messages and bugs into flagged messages, never throws', () => {
    const bad = runInputs({ ...base, req: { ...DEFAULT_REQUIREMENTS, minLength: 30, maxLength: 20 } });
    expect(bad).toEqual({ ok: false, error: 'The minimum length (30) is above the maximum (20).' });
    const empty = runInputs({ ...base, sentence: '' });
    expect(empty.ok).toBe(false);
    const broken = runInputs({ ...base, sentence: 'hello there', sentenceOptions: null as unknown as GenerateInputs['sentenceOptions'] });
    expect(broken.ok).toBe(false);
    expect(!broken.ok && broken.unexpected).toBe(true);
  });

  it('draws the nearest sentence and fits it when no sentence the tool draws fits the rules', () => {
    const tight = runInputs({ ...base, req: { ...DEFAULT_REQUIREMENTS, minLength: 4, maxLength: 8 } });
    if (!tight.ok) throw new Error(tight.error);
    expect(tight.warnings).toContain(NEAREST_WARNING);
    for (const s of tight.suggestions) expect(s.password.length).toBeLessThanOrEqual(8);
  });

  it('says the same of the nearest sentence when it is kept as when it was drawn, and never that its plan meets a target it misses', () => {
    const req = { ...DEFAULT_REQUIREMENTS, minLength: 6, maxLength: 8, targetBits: 40 };
    const drawn = runInputs({ ...base, req });
    if (!drawn.ok || !drawn.generated || !drawn.plan) throw new Error('expected a sentence and its plan');
    expect(drawn.plan.bits).toBeLessThan(40);
    expect(drawn.plan.meetsTarget).toBe(false); // drawn under rules with no target, judged against the user's
    const kept = runInputs({ ...base, req, sentence: drawn.generated });
    if (!kept.ok) throw new Error(kept.error);
    expect(kept.warnings).toContain(NEAREST_WARNING);
    expect(kept.plan).toEqual(drawn.plan);
    // Rules a sentence can be drawn for say nothing of the nearest, kept or drawn.
    const loose = runInputs({ ...base, sentence: drawn.generated });
    expect(loose.ok && loose.warnings).not.toContain(NEAREST_WARNING);
  });

  it('fits a drawn sentence with the fitting options: compress toward a length, and no shrinking', () => {
    const drawn = runInputs(base);
    if (!drawn.ok || !drawn.generated) throw new Error('expected a sentence');
    const toward = runInputs({ ...base, sentence: drawn.generated, sentenceOptions: { ...DEFAULT_SENTENCE_OPTIONS, targetLength: 16 } });
    expect(toward.ok && toward.suggestions.every((s) => s.password.length <= 16)).toBe(true);
    expect(toward.ok && toward.generated).toEqual(drawn.generated);
    const whole = runInputs({ ...base, sentence: drawn.generated, sentenceOptions: { ...DEFAULT_SENTENCE_OPTIONS, shrink: 'none', smallWordInitials: false } });
    expect(whole.ok && whole.suggestions.every((s) => s.steps.every((step) => !step.startsWith('shortened')))).toBe(true);
  });

  it('gives the batch\'s sentence as fitted, made-up nouns in, and every swap lands in one of its words', () => {
    const req = { ...DEFAULT_REQUIREMENTS, madeUp: 1, twists: 3, count: 10 };
    for (const sentence of [null, 'my brother keeps seven cats in a barn']) {
      const o = runInputs({ ...base, req, sentence });
      if (!o.ok) throw new Error(o.error);
      const words = o.typedWords!;
      expect(words.filter(isMadeUpNoun)).toHaveLength(1); // "cats" is on the noun list, so the user's sentence gets one too
      if (typeof sentence === 'string') expect(words).not.toContain('cats');
      // In order, not side by side: shrinking can bring a swap's letters together ("totems" typed "ttms" takes tt→t), and an eased word has its own spelling.
      for (const s of o.suggestions) for (const t of s.twists) expect(words.some((w) => inOrder(t.mapping.from, w) || easedText(w).includes(t.mapping.from)), `${t.mapping.from} in ${t.before}: ${words.join(' ')}`).toBe(true);
    }
  });

  it('keys the sentence, the rules, the fitting options and the swaps', () => {
    const k = inputsKey(base);
    expect(inputsKey({ ...base, req: { ...DEFAULT_REQUIREMENTS, twists: 3 } })).not.toBe(k);
    expect(inputsKey({ ...base, mappings: BUILT_IN_MAPPINGS.slice(1) })).not.toBe(k);
    expect(inputsKey({ ...base, sentenceOptions: { ...DEFAULT_SENTENCE_OPTIONS, targetLength: 12 } })).not.toBe(k);
    const reordered = Object.fromEntries(Object.entries(DEFAULT_REQUIREMENTS).reverse()) as typeof DEFAULT_REQUIREMENTS;
    expect(inputsKey({ ...base, req: reordered })).toBe(k);
    const s = inputsKey({ ...base, sentence: 'a' });
    expect(inputsKey({ ...base, sentence: 'b' })).not.toBe(s);
    expect(inputsKey({ ...base, sentence: { slots: ['adj'], words: ['sleepy'] } })).not.toBe(k);
  });
});
