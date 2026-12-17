import { describe, expect, it } from 'vitest';
import { inputsKey, runInputs, type GenerateInputs } from '../lib/engine';
import { defaultSentenceOptions } from '../lib/fromSentence';
import { defaultRequirements } from '../lib/generate';
import { clearRunning, clearSession, isOutcome, isSuggestion, loadRunning, loadSession, markRunning, parseSession, RUNNING_KEY, saveSession, SESSION_KEY } from './sessionStore';
import { maxStoredHint, memoryStore } from './storage';


import { builtInMappings } from '../lib/swaps';
import { limits } from '../lib/catalog';

const inputs: GenerateInputs = { req: defaultRequirements(), sentence: null, sentenceOptions: defaultSentenceOptions(), mappings: builtInMappings() };

describe('session store', () => {
  it('round-trips a real outcome so the current passwords survive a reload', () => {
    const outcome = runInputs(inputs);
    expect(outcome.ok).toBe(true);
    const store = memoryStore();
    const session = { key: inputsKey(inputs), round: 2, outcome, edited: 'my secret sentence' };
    saveSession(store, session);
    const back = loadSession(store);
    expect(back).toEqual(JSON.parse(JSON.stringify(session)));
    expect(back?.outcome && back.outcome.ok && back.outcome.suggestions[0]!.password).toBe(outcome.ok ? outcome.suggestions[0]!.password : '');
    clearSession(store);
    expect(loadSession(store)).toBeUndefined();
  });

  it('keeps a stored error outcome and an empty outcome', () => {
    const bad = runInputs({ ...inputs, req: { ...defaultRequirements(), minLength: 30, maxLength: 20 } });
    expect(bad.ok).toBe(false);
    expect(parseSession({ key: 'k', round: 0, outcome: bad })).toEqual({ key: 'k', round: 0, outcome: bad });
    expect(parseSession({ key: 'k', round: 0, sentence: '', outcome: null })?.outcome).toBeNull();
  });

  it('keeps the made-up sentence, and drops only that when it is malformed', () => {
    const generated = { slots: ['noun', 'verb', 'noun'], words: ['otters', 'paint', 'boats'] };
    expect(parseSession({ key: 'k', round: 0, sentence: '', outcome: null, generated })?.generated).toEqual(generated);
    for (const bad of [{ slots: ['adj'], words: ['a', 'b'] }, { slots: ['toString'], words: ['x'] }, { slots: [], words: [] }, 'sleepy otters']) {
      const back = parseSession({ key: 'k', round: 0, sentence: '', outcome: null, generated: bad });
      expect(back).toBeDefined();
      expect(back?.generated).toBeUndefined();
    }
  });

  it('drops a kept sentence the tool could not have drawn, and keeps the rest of the session', () => {
    const outcome = runInputs(inputs);
    const slots = ['num', 'noun', 'verb', 'noun'];
    for (const words of [['42', 'password', 'password', 'pasword'], ['85', '', 'cadets', 'otters']]) {
      const raw = { key: 'k', round: 3, outcome, generated: { slots, words }, edited: 'my secret sentence' };
      expect(parseSession(raw), words.join(' ')).toEqual({ key: 'k', round: 3, outcome, edited: 'my secret sentence' });
      const store = memoryStore();
      store.setItem(SESSION_KEY, JSON.stringify(raw));
      expect(loadSession(store)?.edited).toBe('my secret sentence');
      expect(store.getItem(SESSION_KEY)).not.toBeNull();
    }
  });

  it('keeps the user\'s own sentence with or without a generated one', () => {
    const generated = { slots: ['noun', 'verb', 'noun'], words: ['otters', 'paint', 'boats'] };
    expect(parseSession({ key: 'k', round: 0, outcome: null, generated, edited: 'sleepy owls' })?.edited).toBe('sleepy owls');
    expect(parseSession({ key: 'k', round: 0, outcome: null, edited: 'sleepy owls' })?.edited).toBe('sleepy owls');
    expect(parseSession({ key: 'k', round: 0, outcome: null, generated, edited: 3 })?.edited).toBeUndefined();
  });

  it('rejects anything malformed rather than trusting it', () => {
    expect(parseSession(null)).toBeUndefined();
    expect(parseSession({ key: 'k' })).toBeUndefined();
    expect(parseSession({ key: 'k', round: 0, sentence: '', outcome: { ok: true } })).toBeUndefined();
    expect(parseSession({ key: 'k', round: 0, sentence: '', outcome: { ok: true, source: 'generated', separator: ';', suggestions: [{ password: 1 }], warnings: [] } })).toBeUndefined();
    expect(isSuggestion({ password: 'x' })).toBe(false);
    expect(isOutcome({ ok: false })).toBe(false);
    expect(isOutcome({ ok: false, error: 'why' })).toBe(true);
  });
});

describe('the mark on a batch being made', () => {
  it('holds the key of the inputs while the batch is made, and is gone once it is, or when the session is forgotten', () => {
    const store = memoryStore();
    expect(loadRunning(store)).toBeUndefined();
    markRunning(store, 'the key');
    expect(loadRunning(store)).toBe('the key');
    clearRunning(store);
    expect(loadRunning(store)).toBeUndefined();
    markRunning(store, 'the key');
    saveSession(store, { key: 'k', round: 0, outcome: null });
    clearSession(store);
    expect(store.getItem(RUNNING_KEY)).toBeNull();
    expect(store.getItem(SESSION_KEY)).toBeNull();
  });

  it('reads anything but a key as no mark, and no storage as none', () => {
    const store = memoryStore();
    for (const raw of ['{ not JSON', '5', 'null', '{"key":"k"}']) {
      store.setItem(RUNNING_KEY, raw);
      expect(loadRunning(store), raw).toBeUndefined();
    }
    expect(loadRunning(undefined)).toBeUndefined();
  });
});

describe('session records the cards cannot read', () => {
  it('rejects a suggestion whose typing profile or plan breakdown lacks the fields a card reads, instead of crashing a render', () => {
    const good = runInputs({ req: { ...defaultRequirements(), count: 1 }, sentence: null, sentenceOptions: defaultSentenceOptions(), mappings: builtInMappings() });
    expect(isOutcome(good)).toBe(true);
    if (!good.ok) throw new Error('unexpected');
    const s = good.suggestions[0]!;
    expect(isSuggestion({ ...s, typing: {} })).toBe(false);
    expect(isSuggestion({ ...s, typing: { ...s.typing, rowsUsed: 'none' } })).toBe(false);
    expect(isSuggestion({ ...s, typing: { ...s.typing, shiftPresses: undefined } })).toBe(false);
    expect(isOutcome({ ...good, plan: { ...good.plan, breakdown: [{ label: 'x' }] } })).toBe(false);
    expect(isOutcome({ ...good, plan: { ...good.plan, breakdown: [{ label: 'x', poolSize: 3, bits: 1.5 }] } })).toBe(true);
  });

  it('rejects swaps, criteria and words the "Why?" panel cannot read (a stored twists: [null] crashed it)', () => {
    const good = runInputs({ req: { ...defaultRequirements(), count: 1, twists: 1 }, sentence: null, sentenceOptions: defaultSentenceOptions(), mappings: builtInMappings() });
    if (!good.ok) throw new Error('unexpected');
    const s = good.suggestions[0]!;
    expect(isSuggestion(s)).toBe(true);
    expect(isSuggestion({ ...s, difficulty: { ...s.difficulty, criteria: [{ ...s.difficulty.criteria[0], id: 'removed-criterion' }] } })).toBe(false);
    const twist = { wordIndex: 0, before: 'otters', after: '0tters', mapping: { from: 'o', to: '0', kind: 'digit' } };
    expect(isSuggestion({ ...s, twists: [twist] })).toBe(true);
    expect(isSuggestion({ ...s, twists: [null] })).toBe(false);
    expect(isSuggestion({ ...s, twists: [{ ...twist, mapping: null }] })).toBe(false);
    expect(isSuggestion({ ...s, twists: [{ ...twist, mapping: { ...twist.mapping, kind: 'toString' } }] })).toBe(false);
    expect(isSuggestion({ ...s, difficulty: { ...s.difficulty, criteria: [null] } })).toBe(false);
    expect(isSuggestion({ ...s, difficulty: { ...s.difficulty, level: 9 } })).toBe(false);
    expect(isSuggestion({ ...s, difficulty: { ...s.difficulty, mode: 'one-footed' } })).toBe(false); // no rubric to show it in
    expect(isSuggestion({ ...s, difficulty: { ...s.difficulty, mode: 'quick' } })).toBe(true);
    expect(isSuggestion({ ...s, difficulty: { ...s.difficulty, measurements: { ...s.difficulty.measurements, seconds: 'slow' } } })).toBe(false);
    expect(isSuggestion({ ...s, words: [{ text: 'x', original: 'x', slot: 'constructor' }] })).toBe(false);
  });

  it('rejects a plan whose figures the bits panel cannot format (text for the length penalty crashed it)', () => {
    const good = runInputs({ req: { ...defaultRequirements(), count: 1 }, sentence: null, sentenceOptions: defaultSentenceOptions(), mappings: builtInMappings() });
    if (!good.ok || !good.plan) throw new Error('unexpected');
    const { plan } = good;
    expect(isOutcome({ ...good, plan: { ...plan, shortest: true, easeSwaps: true } })).toBe(true);
    for (const bad of [
      { ...plan, lengthPenaltyBits: '9' },
      { ...plan, lengthPenaltyBits: undefined },
      { ...plan, maxLength: '32' },
      { ...plan, maxLength: undefined },
      { ...plan, meetsTarget: 'yes' },
      { ...plan, meetsTarget: undefined },
      { ...plan, shortest: 'yes' },
      { ...plan, easeSwaps: 1 },
    ]) {
      expect(isOutcome({ ...good, plan: bad }), JSON.stringify(bad)).toBe(false);
    }
  });

  it('rejects difficulty measurements short of a criterion: another typing mode scores the card again from them (a stored measurements: {} crashed "Why?")', () => {
    const good = runInputs({ req: { ...defaultRequirements(), count: 1 }, sentence: null, sentenceOptions: defaultSentenceOptions(), mappings: builtInMappings() });
    if (!good.ok) throw new Error('unexpected');
    const s = good.suggestions[0]!;
    expect(Object.keys(s.difficulty.measurements)).toHaveLength(11);
    for (const id of Object.keys(s.difficulty.measurements)) {
      const measurements = { ...s.difficulty.measurements, [id]: undefined };
      expect(isSuggestion({ ...s, difficulty: { ...s.difficulty, measurements } }), id).toBe(false);
    }
    expect(isSuggestion({ ...s, difficulty: { ...s.difficulty, measurements: {} } })).toBe(false);
    expect(isSuggestion({ ...s, difficulty: { ...s.difficulty, mode: 'two-finger' } })).toBe(true); // scored again from the memory load, which is there
  });

  it('rejects a batch with no passwords in it, which the engine never makes and the page would draw as nothing at all', () => {
    const good = runInputs({ req: { ...defaultRequirements(), count: 1 }, sentence: null, sentenceOptions: defaultSentenceOptions(), mappings: builtInMappings() });
    expect(isOutcome({ ...good, suggestions: [] })).toBe(false);
    expect(parseSession({ key: 'k', round: 0, outcome: { ...good, suggestions: [] } })).toBeUndefined();
  });

  it('rejects a password or a hint longer than the app ever makes: every card is scored again on load, and such text could hold the tab for good', () => {
    const good = runInputs({ req: { ...defaultRequirements(), count: 1 }, sentence: null, sentenceOptions: defaultSentenceOptions(), mappings: builtInMappings() });
    if (!good.ok) throw new Error('unexpected');
    const s = good.suggestions[0]!;
    expect(isSuggestion({ ...s, password: 'a'.repeat(limits().maxLength), hint: 'x'.repeat(maxStoredHint()) })).toBe(true);
    expect(isSuggestion({ ...s, password: 'a'.repeat(limits().maxLength + 1) })).toBe(false);
    expect(isSuggestion({ ...s, password: '' })).toBe(false);
    expect(isSuggestion({ ...s, hint: 'x'.repeat(maxStoredHint() + 1) })).toBe(false);
  });

  it('keeps every card made from a sentence at its cap, whose hint is longer than the sentence by the number, the padding and its tag', () => {
    const words = 'Sally eats sweets on Sundays and then some more words to fill the line up ';
    const sentence = words.repeat(Math.ceil(limits().maxHintLength / words.length)).slice(0, limits().maxHintLength);
    let longest = 0;
    for (const rules of [{}, { minDigits: 4 }, { minLength: limits().maxLength, maxLength: limits().maxLength, minDigits: 4, madeUp: 3 }]) {
      for (const own of [sentence, 'my cat naps']) {
        const made = runInputs({ req: { ...defaultRequirements(), ...rules }, sentence: own, sentenceOptions: defaultSentenceOptions(), mappings: builtInMappings() });
        if (!made.ok) throw new Error(made.error);
        expect(isOutcome(JSON.parse(JSON.stringify(made)))).toBe(true);
        longest = Math.max(longest, ...made.suggestions.map((s) => s.hint.length));
      }
    }
    expect(longest).toBeGreaterThan(limits().maxHintLength); // the reason the stored limit is not the sentence's own
    expect(longest).toBeLessThanOrEqual(maxStoredHint());
  });

  it('rejects a round that is not a count Refresh can add one to', () => {
    for (const round of [-1, 0.5, 1e308, 2 ** 53]) expect(parseSession({ key: 'k', round, outcome: null }), String(round)).toBeUndefined();
    expect(parseSession({ key: 'k', round: 424242, outcome: null })?.round).toBe(424242);
  });

  it('removes a stored session that does not parse, so a reload starts clean', () => {
    const store = memoryStore();
    store.setItem('elegant-passwords:session:v1', JSON.stringify({ key: 'k', round: 0, sentence: '', outcome: { ok: true } }));
    expect(loadSession(store)).toBeUndefined();
    expect(store.getItem('elegant-passwords:session:v1')).toBeNull();
  });
});
