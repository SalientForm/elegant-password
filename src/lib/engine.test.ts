import { describe, expect, it, vi } from 'vitest';
import { generate, inputsKey, runInputs, type GenerateInputs } from './engine';
import { defaultSentenceOptions } from './fromSentence';
import { defaultRequirements, drawSentence, fittedShortfallWarning, nearestWarning, shortfallWarning } from './generate';
import { seeded } from './testRandom';
import { easedText } from './ease';
import { isMadeUpNoun } from './grammar';
import { builtInMappings } from './swaps';
import { limits } from './catalog';

const inOrder = (from: string, word: string) => {
  let found = 0;
  for (const c of word) if (found < from.length && c === from[found]) found++;
  return found === from.length;
};

// Sentence draws are spied on, calling through, so the tests below can count them.
vi.mock('./generate', { spy: true });

const base: GenerateInputs = { req: defaultRequirements(), sentence: null, sentenceOptions: defaultSentenceOptions(), mappings: builtInMappings() };

describe('engine', () => {
  it('fits a drawn sentence and the user\'s own through the one engine, and returns plain data', () => {
    const g = runInputs(base);
    expect(g.ok && g.source === 'drawn' && g.suggestions.length === defaultRequirements().count && !!g.plan && !!g.generated).toBe(true);
    const s = runInputs({ ...base, sentence: 'Sally eats sweets on Sundays' });
    expect(s.ok && s.source === 'own' && s.suggestions.length > 0 && s.plan === undefined && s.generated === undefined).toBe(true);
    expect(JSON.parse(JSON.stringify(g))).toEqual(g);
  });

  it('warns when no password from the user\'s own sentence reaches the target, with advice for a sentence of their own', () => {
    const short = runInputs({ ...base, req: { ...defaultRequirements(), targetBits: 200 }, sentence: 'Sally eats sweets on Sundays' });
    if (!short.ok) throw new Error(short.error);
    const best = Math.max(...short.suggestions.map((s) => s.bits));
    expect(short.warnings[0]).toBe(`Fitted to the rules and the fitting options, these passwords reach at most ${best.toFixed(1)} bits, below the 200-bit target. Use a longer sentence, shrink fewer words, or use fewer initials and two-letter words.`);
    const met = runInputs({ ...base, req: { ...defaultRequirements(), targetBits: 0 }, sentence: 'Sally eats sweets on Sundays' });
    expect(met.ok && met.warnings.some((w) => w.includes('-bit target'))).toBe(false);
  });

  it('draws another sentence when its plan reaches the target but fitting takes every card below it, a few times at most', () => {
    // Seeds whose first sentence, shortened at the defaults, read below 40 bits: about one batch of one card in 600,
    // the "at most 39.9 bits, below the 40-bit target" a test of the defaults once met now and then.
    const one = { ...defaultRequirements(), count: 1 };
    for (const seed of [538, 721, 925, 1228, 1539, 3371, 3626]) {
      const r = generate(one, { rng: seeded(seed) });
      expect(r.warnings, `seed ${seed}`).toEqual([]);
      expect(r.suggestions[0]!.bits, `seed ${seed}`).toBeGreaterThanOrEqual(defaultRequirements().targetBits);
    }
    // Fitting options that take every sentence below it: limits.json's maxTargetDraws sentences, then the warning.
    const draws = vi.mocked(drawSentence).mock.calls.length;
    const squeezed = { ...defaultSentenceOptions(), targetLength: 8 };
    const missed = generate({ ...defaultRequirements(), count: 3 }, { rng: seeded(1), sentenceOptions: squeezed });
    expect(vi.mocked(drawSentence).mock.calls.length - draws).toBe(limits().maxTargetDraws);
    expect(missed.plan!.meetsTarget).toBe(true);
    expect(missed.warnings[0]).toMatch(/^Fitted to the rules and the fitting options, these passwords reach at most [0-9.]+ bits, below the 40-bit target\./);
    // A kept sentence is the user's choice: never drawn again.
    const kept = generate({ ...defaultRequirements(), count: 3 }, { rng: seeded(1), sentenceOptions: squeezed, sentence: missed.sentence });
    expect(vi.mocked(drawSentence).mock.calls.length - draws).toBe(limits().maxTargetDraws);
    expect(kept.sentence).toEqual(missed.sentence);
  });

  it('never says a figure short of the target as the target: one decimal, or more where one would round up to it', () => {
    const req = { ...defaultRequirements(), targetBits: 40 };
    expect(fittedShortfallWarning(39.966, req)).toMatch(/^Fitted to the rules and the fitting options, these passwords reach at most 39\.97 bits, below the 40-bit target\./);
    expect(fittedShortfallWarning(39.94, req)).toMatch(/at most 39\.9 bits, below/);
    expect(fittedShortfallWarning(39.9996, req)).toMatch(/at most 39\.999 bits, below/);
    expect(shortfallWarning(39.96, req)).toMatch(/^The length limits allow at most 39\.96 bits, below the 40-bit target\./);
  });

  it('turns requirement problems into messages and bugs into flagged messages, never throws', () => {
    const bad = runInputs({ ...base, req: { ...defaultRequirements(), minLength: 30, maxLength: 20 } });
    expect(bad).toEqual({ ok: false, error: 'The minimum length (30) is above the maximum (20).' });
    const empty = runInputs({ ...base, sentence: '' });
    expect(empty.ok).toBe(false);
    const broken = runInputs({ ...base, sentence: 'hello there', sentenceOptions: null as unknown as GenerateInputs['sentenceOptions'] });
    expect(broken.ok).toBe(false);
    expect(!broken.ok && broken.unexpected).toBe(true);
  });

  it('draws the nearest sentence and fits it when no sentence the tool draws fits the rules', () => {
    const tight = runInputs({ ...base, req: { ...defaultRequirements(), minLength: 4, maxLength: 8 } });
    if (!tight.ok) throw new Error(tight.error);
    expect(tight.warnings).toContain(nearestWarning());
    for (const s of tight.suggestions) expect(s.password.length).toBeLessThanOrEqual(8);
  });

  it('says the same of the nearest sentence when it is kept as when it was drawn, and never that its plan meets a target it misses', () => {
    const req = { ...defaultRequirements(), minLength: 6, maxLength: 8, targetBits: 40 };
    const drawn = runInputs({ ...base, req });
    if (!drawn.ok || !drawn.generated || !drawn.plan) throw new Error('expected a sentence and its plan');
    expect(drawn.plan.bits).toBeLessThan(40);
    expect(drawn.plan.meetsTarget).toBe(false); // drawn under rules with no target, judged against the user's
    const kept = runInputs({ ...base, req, sentence: drawn.generated });
    if (!kept.ok) throw new Error(kept.error);
    expect(kept.warnings).toContain(nearestWarning());
    expect(kept.plan).toEqual(drawn.plan);
    // Rules a sentence can be drawn for say nothing of the nearest, kept or drawn.
    const loose = runInputs({ ...base, sentence: drawn.generated });
    expect(loose.ok && loose.warnings).not.toContain(nearestWarning());
  });

  it('fits a drawn sentence with the fitting options: compress toward a length, and no shrinking', () => {
    const drawn = runInputs(base);
    if (!drawn.ok || !drawn.generated) throw new Error('expected a sentence');
    const toward = runInputs({ ...base, sentence: drawn.generated, sentenceOptions: { ...defaultSentenceOptions(), targetLength: 16 } });
    expect(toward.ok && toward.suggestions.every((s) => s.password.length <= 16)).toBe(true);
    expect(toward.ok && toward.generated).toEqual(drawn.generated);
    const whole = runInputs({ ...base, sentence: drawn.generated, sentenceOptions: { ...defaultSentenceOptions(), shrink: 'none', smallWordInitials: false } });
    expect(whole.ok && whole.suggestions.every((s) => s.steps.every((step) => !step.startsWith('shortened')))).toBe(true);
  });

  it('gives the batch\'s sentence as fitted, made-up nouns in, and every swap lands in one of its words', () => {
    const req = { ...defaultRequirements(), madeUp: 1, twists: 3, count: 10 };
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
    expect(inputsKey({ ...base, req: { ...defaultRequirements(), twists: 3 } })).not.toBe(k);
    expect(inputsKey({ ...base, mappings: builtInMappings().slice(1) })).not.toBe(k);
    expect(inputsKey({ ...base, sentenceOptions: { ...defaultSentenceOptions(), targetLength: 12 } })).not.toBe(k);
    const reordered = Object.fromEntries(Object.entries(defaultRequirements()).reverse()) as ReturnType<typeof defaultRequirements>;
    expect(inputsKey({ ...base, req: reordered })).toBe(k);
    const s = inputsKey({ ...base, sentence: 'a' });
    expect(inputsKey({ ...base, sentence: 'b' })).not.toBe(s);
    expect(inputsKey({ ...base, sentence: { slots: ['adj'], words: ['sleepy'] } })).not.toBe(k);
  });
});
