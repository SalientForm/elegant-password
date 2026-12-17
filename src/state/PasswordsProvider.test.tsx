// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { inputsKey, runInputs, type GenerateInputs, type Outcome } from '../lib/engine';
import { defaultSentenceOptions } from '../lib/fromSentence';
import { defaultRequirements, nearestWarning } from '../lib/generate';
import { activeMappings, builtInMappings, mappingKey } from '../lib/swaps';
import { CONFIG_KEY, EARLIER_KEYS, loadSettings, REQUIREMENTS_KEY, saveSettings } from './configStore';
import { SELECTED_KEY } from './selectedStore';
import { loadSession, RUNNING_KEY, SESSION_KEY } from './sessionStore';
import type { ZxcvbnCheck } from './zxcvbnCheck';
import { memoryStore, type KeyValueStore } from './storage';
import { PasswordsProvider, usePasswords } from './PasswordsProvider';

/** Said in place of a batch the tab stopped in the middle of (web.batch.unfinished). */
const UNFINISHED =
  'This tab stopped while these passwords were being made, so they have not been made again: making them may be what stopped it. Change the sentence or the options, or press Refresh to try again.';
import { currentSlow, dismissSlow } from './slow';

/** The user's own sentence a run was given, or null. */
const own = (i: GenerateInputs) => (typeof i.sentence === 'string' ? i.sentence : null);
/** The drawn sentence a run kept (null: draw one); undefined when it ran the user's own. */
const drawnOf = (i: GenerateInputs) => (typeof i.sentence === 'string' ? undefined : i.sentence);

afterEach(cleanup);

/** The configuration saved in a store (configStore.ts), as written: the config file's own keys. */
const savedConfig = (store: KeyValueStore) => JSON.parse(store.getItem(CONFIG_KEY)!) as { 'typing-mode': string; rules: Record<string, unknown>; options: Record<string, unknown> };

type Engine = (inputs: GenerateInputs) => Outcome;

/** The engine, counting its runs. */
function countingEngine(): Engine & { runs: GenerateInputs[] } {
  const runs: GenerateInputs[] = [];
  return Object.assign(
    (inputs: GenerateInputs) => {
      runs.push(inputs);
      return runInputs(inputs);
    },
    { runs },
  );
}

function Probe() {
  const p = usePasswords();
  const first = p.outcome?.ok ? p.outcome.suggestions[0] : undefined;
  return (
    <div>
      <output data-testid="busy">{String(p.busy)}</output>
      <output data-testid="stale">{String(p.stale)}</output>
      <output data-testid="dirty">{String(p.dirty)}</output>
      <output data-testid="draft">{p.draft.req.twists}</output>
      <output data-testid="applied">{p.applied.req.twists}</output>
      <output data-testid="first">{first?.password ?? ''}</output>
      <output data-testid="sentence">{p.generated?.words.join(' ') ?? ''}</output>
      <output data-testid="box">{p.sentence}</output>
      <output data-testid="source">{p.sentenceSource ?? ''}</output>
      <output data-testid="hints">{p.outcome?.ok ? [...new Set(p.outcome.suggestions.map((s) => s.hint))].join('|') : ''}</output>
      <output data-testid="error">{p.outcome && !p.outcome.ok ? p.outcome.error : ''}</output>
      <output data-testid="warnings">{p.outcome?.ok ? p.outcome.warnings.join(' | ') : ''}</output>
      <output data-testid="selected">{p.selected.map((e) => e.password).join('|')}</output>
      <output data-testid="problems">{p.problems.map((x) => x.message).join('|')}</output>
      <output data-testid="notice">{p.notice ?? ''}</output>
      <output data-testid="typing-mode">{p.typingMode}</output>
      <output data-testid="draft-comfort">{p.draft.req.comfort}</output>
      <output data-testid="applied-comfort">{p.applied.req.comfort}</output>
      <output data-testid="persisted">{p.persistence.list}</output>
      <output data-testid="symbols">{p.draft.req.allowedSymbols}</output>
      <button onClick={() => p.setReq({ ...p.draft.req, allowedSymbols: '!@ aé!' })}>odd-symbols</button>
      <button onClick={() => p.setTypingMode('one-handed')}>one-handed</button>
      <button onClick={() => p.setReq({ ...p.draft.req, twists: 3 })}>twists3</button>
      <button onClick={() => p.setReq({ ...p.draft.req, minLength: 40, maxLength: 20 })}>contradict</button>
      <button onClick={() => p.setReq({ ...p.draft.req, minLength: 20 })}>fix</button>
      <button onClick={() => p.setReq({ ...p.draft.req, minLength: 4, maxLength: 8 })}>tight</button>
      {/* Consistent, but no sentence fits: eight capitals in eight characters leave no room for a separator between two words. */}
      <button onClick={() => p.setReq({ ...p.draft.req, minUppercase: 8, minDigits: 0, minSymbols: 0, minLength: 1, maxLength: 8 })}>unfittable</button>
      <button onClick={() => p.setReq(defaultRequirements())}>defaults</button>
      <button onClick={p.apply}>apply</button>
      <button onClick={p.discard}>discard</button>
      <button onClick={p.regenerate}>again</button>
      <button onClick={p.newSentence}>new-sentence</button>
      <button onClick={() => first && p.addSelected(first)}>add</button>
      <button onClick={() => p.selected[0] && p.removeSelected(p.selected[0].password)}>remove</button>
      <button onClick={() => p.setSentence('Sally eats sweets on Sundays')}>type</button>
      <button onClick={() => p.setSentence(`  ${p.generated?.words.join('  ')} `)}>respace</button>
      <button onClick={() => p.setSentence(p.generated?.words.join(' ') ?? '')}>untype</button>
      <button onClick={() => p.setSentence('')}>clear</button>
      <button onClick={() => p.setMappingSettings({ ...p.draft.mappingSettings, disabled: [mappingKey(builtInMappings()[0]!)] })}>disable-one</button>
    </div>
  );
}

const mount = (engine: Engine, local = memoryStore(), session = memoryStore(), debounceMs = 0) => {
  const utils = render(
    <PasswordsProvider engine={engine} local={local} session={session} debounceMs={debounceMs}>
      <Probe />
    </PasswordsProvider>,
  );
  return { ...utils, local, session };
};

const text = (id: string) => screen.getByTestId(id).textContent;
const settled = async () => {
  await waitFor(() => expect(text('busy')).toBe('false'));
  await waitFor(() => expect(text('first')).not.toBe(''));
};

describe('PasswordsProvider', () => {
  it('generates on mount, and again only when changes are applied or a new batch is asked for', async () => {
    const gen = countingEngine();
    mount(gen);
    await settled();
    expect(gen.runs).toHaveLength(1);
    expect(text('dirty')).toBe('false');

    // Editing makes a draft; nothing runs and nothing is applied.
    fireEvent.click(screen.getByText('twists3'));
    expect(text('dirty')).toBe('true');
    expect(text('draft')).toBe('3');
    expect(text('applied')).toBe(String(defaultRequirements().twists));
    await new Promise((r) => setTimeout(r, 20));
    expect(gen.runs).toHaveLength(1);

    // Applying regenerates with the draft.
    fireEvent.click(screen.getByText('apply'));
    await waitFor(() => expect(gen.runs).toHaveLength(2));
    expect(gen.runs[1]!.req.twists).toBe(3);
    expect(text('dirty')).toBe('false');
    expect(text('applied')).toBe('3');

    // A new batch with the same inputs.
    const before = text('first');
    await settled();
    fireEvent.click(screen.getByText('again'));
    await waitFor(() => expect(gen.runs).toHaveLength(3));
    await settled();
    expect(text('first')).not.toBe(before);

    // Typing in the box is a draft too; applied, the passwords are made from it.
    fireEvent.click(screen.getByText('type'));
    expect(text('dirty')).toBe('true');
    await new Promise((r) => setTimeout(r, 20));
    expect(gen.runs).toHaveLength(3);
    fireEvent.click(screen.getByText('apply'));
    await waitFor(() => expect(gen.runs).toHaveLength(4));
    expect(own(gen.runs[3]!)).toBe('Sally eats sweets on Sundays');
    expect(text('dirty')).toBe('false');
  });

  it('reports a batch that takes over 2 s as slow work, and keeps the batch', async () => {
    let t = 0;
    const clock = vi.spyOn(performance, 'now').mockImplementation(() => t);
    const slowEngine: Engine = (inputs) => {
      t += 2600;
      return runInputs(inputs);
    };
    mount(slowEngine);
    await settled();
    expect(currentSlow()).toEqual({ what: 'Making passwords', ms: 2600 });
    clock.mockRestore();
    dismissSlow();
  });

  it('discards a draft, and "Refresh" applies one', async () => {
    const gen = countingEngine();
    mount(gen);
    await settled();
    fireEvent.click(screen.getByText('twists3'));
    fireEvent.click(screen.getByText('discard'));
    expect(text('dirty')).toBe('false');
    expect(text('draft')).toBe(String(defaultRequirements().twists));
    fireEvent.click(screen.getByText('twists3'));
    fireEvent.click(screen.getByText('again'));
    await waitFor(() => expect(gen.runs).toHaveLength(2));
    expect(gen.runs[1]!.req.twists).toBe(3);
    expect(text('dirty')).toBe('false');
  });

  it('keeps the current passwords across a reload without rolling new ones', async () => {
    const gen = countingEngine();
    const { local, session, unmount } = mount(gen);
    await settled();
    const shown = text('first');
    expect(loadSession(session)?.outcome).toBeTruthy();
    unmount();
    // A fresh mount with the same stores is what a reload is.
    const gen2 = countingEngine();
    mount(gen2, local, session);
    await settled();
    expect(text('first')).toBe(shown);
    expect(gen2.runs).toHaveLength(0);
    const stored = loadSession(session)!;
    expect(stored.generated?.words.join(' ')).toBe(text('sentence'));
    expect(stored.key).toBe(
      inputsKey({ req: defaultRequirements(), sentence: stored.generated ?? null, sentenceOptions: defaultSentenceOptions(), mappings: activeMappings(loadSettings(local).mappingSettings) }),
    );
  });

  it('keeps the made-up sentence through Refresh, rule changes, an error and a reload; only "new sentence" draws another', async () => {
    const gen = countingEngine();
    const { local, session, unmount } = mount(gen);
    await settled();
    const sentence = text('sentence')!;
    expect(sentence).not.toBe('');
    expect(text('hints')).toBe(sentence); // every card is built from it

    // Refresh: new passwords, the same sentence, one run.
    const first = text('first');
    fireEvent.click(screen.getByText('again'));
    await waitFor(() => expect(gen.runs).toHaveLength(2));
    await settled();
    expect(text('first')).not.toBe(first);
    expect(text('sentence')).toBe(sentence);
    expect(text('hints')).toBe(sentence);
    expect(drawnOf(gen.runs[1]!)?.words.join(' ')).toBe(sentence);

    // An applied rule change rebuilds the cards from the same sentence.
    fireEvent.click(screen.getByText('twists3'));
    fireEvent.click(screen.getByText('apply'));
    await waitFor(() => expect(gen.runs).toHaveLength(3));
    await settled();
    expect(text('sentence')).toBe(sentence);
    expect(text('hints')).toBe(sentence);

    // Rules it cannot fit give an error, and the sentence is still kept.
    fireEvent.click(screen.getByText('unfittable'));
    fireEvent.click(screen.getByText('apply'));
    await waitFor(() => expect(text('error')).not.toBe(''));
    expect(text('sentence')).toBe(sentence);

    // A reload keeps it too.
    unmount();
    mount(countingEngine(), local, session);
    await waitFor(() => expect(text('error')).not.toBe(''));
    expect(text('sentence')).toBe(sentence);

    // Only "new sentence" changes it (here after loosening the rules again).
    fireEvent.click(screen.getByText('defaults'));
    fireEvent.click(screen.getByText('apply'));
    await settled();
    expect(text('sentence')).toBe(sentence);
    expect(text('hints')).toBe(sentence);
    fireEvent.click(screen.getByText('new-sentence'));
    await waitFor(() => expect(text('sentence')).not.toBe(sentence));
    await settled();
    expect(text('hints')).toBe(text('sentence'));
  });

  it('draws a new sentence on load when the stored one is not one the tool makes', async () => {
    const { local, session, unmount } = mount(countingEngine());
    await settled();
    unmount();
    const broken = { slots: ['num', 'noun', 'verb', 'noun'], words: ['85', '', 'cadets', 'otters'] };
    session.setItem(SESSION_KEY, JSON.stringify({ ...loadSession(session)!, generated: broken }));
    const gen = countingEngine();
    mount(gen, local, session);
    await waitFor(() => expect(gen.runs).toHaveLength(1)); // the stored batch is on screen until this run lands
    await settled();
    expect(drawnOf(gen.runs[0]!)).toBeNull();
    await waitFor(() => expect(text('sentence')).not.toBe(''));
    expect(text('sentence')).not.toBe(broken.words.join(' '));
    expect(text('error')).toBe('');
    expect(loadSession(session)!.generated?.words.join(' ')).toBe(text('sentence'));
  });

  it('keeps the user\'s own sentence through a reload even when the stored generated one is dropped', async () => {
    const { local, session, unmount } = mount(countingEngine());
    await settled();
    unmount();
    const broken = { slots: ['num', 'noun', 'verb', 'noun'], words: ['85', '', 'cadets', 'otters'] };
    session.setItem(SESSION_KEY, JSON.stringify({ ...loadSession(session)!, generated: broken, edited: 'my secret sentence' }));
    const gen = countingEngine();
    mount(gen, local, session);
    await waitFor(() => expect(gen.runs).toHaveLength(1));
    await settled();
    expect(own(gen.runs[0]!)).toBe('my secret sentence');
    expect(text('box')).toBe('my secret sentence');
    expect(text('source')).toBe('own');
    expect(loadSession(session)!.edited).toBe('my secret sentence');
  });

  it('persists applied settings, the applied sentence and the list; drafts are not persisted', async () => {
    const gen = countingEngine();
    const { local, session, unmount } = mount(gen);
    await settled();
    fireEvent.click(screen.getByText('twists3'));
    expect(savedConfig(local).options.swaps).toBe(defaultRequirements().twists);
    fireEvent.click(screen.getByText('apply'));
    await waitFor(() => expect(savedConfig(local).options.swaps).toBe(3));
    await settled(); // let the regenerated batch land before adding from it

    fireEvent.click(screen.getByText('add'));
    const added = text('first')!;
    expect(text('selected')).toBe(added);
    fireEvent.click(screen.getByText('add')); // adding twice keeps one
    expect(text('selected')).toBe(added);
    // Saved with the configuration that made it, which scoring never reads.
    expect(JSON.parse(local.getItem(SELECTED_KEY)!)).toEqual([expect.objectContaining({ password: added, hint: expect.any(String), config: savedConfig(local) })]);

    fireEvent.click(screen.getByText('type'));
    await new Promise((r) => setTimeout(r, 20));
    expect(JSON.parse(session.getItem(SESSION_KEY)!).edited).toBeUndefined();
    fireEvent.click(screen.getByText('apply'));
    await waitFor(() => expect(JSON.parse(session.getItem(SESSION_KEY)!).edited).toBe('Sally eats sweets on Sundays'));
    unmount();

    mount(countingEngine(), local, session);
    expect(text('selected')).toBe(added);
    expect(text('applied')).toBe('3');
    expect(text('dirty')).toBe('false');
    fireEvent.click(screen.getByText('remove'));
    await waitFor(() => expect(text('selected')).toBe(''));
    expect(JSON.parse(local.getItem(SELECTED_KEY)!)).toEqual([]);
  });

  it('applies the symbols field as the symbols the tool uses, so a reload brings back the same rules and the same passwords', async () => {
    const gen = countingEngine();
    const { local, session, unmount } = mount(gen);
    await settled();
    fireEvent.click(screen.getByText('odd-symbols')); // a space, a letter and a symbol twice among the symbols
    expect(text('symbols')).toBe('!@ aé!'); // the draft is what was typed
    fireEvent.click(screen.getByText('apply'));
    await waitFor(() => expect(gen.runs).toHaveLength(2));
    await settled();
    expect(gen.runs[1]!.req.allowedSymbols).toBe('!@');
    expect(text('symbols')).toBe('!@');
    expect(text('dirty')).toBe('false');
    expect(savedConfig(local).rules.symbols).toBe('!@');
    const shown = text('first');
    unmount();

    const gen2 = countingEngine();
    mount(gen2, local, session);
    await settled();
    expect(text('symbols')).toBe('!@');
    expect(text('notice')).toBe('');
    expect(text('first')).toBe(shown);
    expect(gen2.runs).toHaveLength(0);
  });

  it('on a shared origin keeps the list and the batch in memory, removes a list an earlier version stored, and says so', async () => {
    const local = memoryStore();
    local.setItem(SELECTED_KEY, JSON.stringify([{ password: 'old;one', hint: 'old one', addedAt: '2026-10-15T00:00:00.000Z' }]));
    local.setItem(REQUIREMENTS_KEY, JSON.stringify({ ...defaultRequirements(), twists: 3 }));
    const session = memoryStore();
    render(
      <PasswordsProvider engine={countingEngine()} local={local} session={session} debounceMs={0} persistSecrets={false}>
        <Probe />
      </PasswordsProvider>,
    );
    await settled();
    expect(local.getItem(SELECTED_KEY)).toBeNull(); // the exposed list is gone, and not read
    expect(text('selected')).toBe('');
    expect(text('applied')).toBe('3'); // settings are not secrets: still read and kept
    fireEvent.click(screen.getByText('add'));
    expect(text('selected')).toBe(text('first'));
    expect(local.getItem(SELECTED_KEY)).toBeNull(); // the list stays in memory
    expect(session.getItem(SESSION_KEY)).toBeNull(); // so does the batch
    expect(text('persisted')).toBe('visit-only');
  });

  it('treats a typing mode as a draft that brings its options: nothing runs or is saved until applied, and Discard reverts both', async () => {
    const gen = countingEngine();
    const { local, session, unmount } = mount(gen);
    await settled();
    fireEvent.click(screen.getByText('one-handed'));
    expect(text('typing-mode')).toBe('one-handed'); // previewed at once
    expect(text('dirty')).toBe('true');
    expect(text('draft-comfort')).toBe('strict');
    expect(text('applied-comfort')).toBe(defaultRequirements().comfort);
    await new Promise((r) => setTimeout(r, 20));
    expect(gen.runs).toHaveLength(1);
    expect(savedConfig(local)['typing-mode']).toBe('ten-finger');
    fireEvent.click(screen.getByText('discard'));
    expect(text('typing-mode')).toBe('ten-finger');
    expect(text('draft-comfort')).toBe(defaultRequirements().comfort);
    const sentence = text('sentence');
    fireEvent.click(screen.getByText('one-handed'));
    fireEvent.click(screen.getByText('apply'));
    await waitFor(() => expect(gen.runs).toHaveLength(2));
    expect(gen.runs[1]!.req).toMatchObject({ comfort: 'strict', shiftReach: true, separator: ' ' });
    expect(drawnOf(gen.runs[1]!)).toBeNull(); // a new mode reshapes the sentence, so it draws a new one
    await settled();
    expect(text('sentence')).not.toBe(sentence);
    expect(savedConfig(local)['typing-mode']).toBe('one-handed');
    expect(savedConfig(local).options).toMatchObject({ comfort: 'strict', 'shift-reach': true, separator: 'space' });
    expect(text('dirty')).toBe('false');
    unmount();
    mount(countingEngine(), local, session);
    expect(text('typing-mode')).toBe('one-handed');
    expect(text('applied-comfort')).toBe('strict');
  });

  it('never applies a draft that contradicts itself: apply and Refresh are refused, and nothing runs, until it is fixed', async () => {
    const gen = countingEngine();
    mount(gen);
    await settled();
    const shown = text('first');
    fireEvent.click(screen.getByText('contradict'));
    expect(text('problems')).toBe('The minimum length (40) is above the maximum (20).');
    fireEvent.click(screen.getByText('apply'));
    fireEvent.click(screen.getByText('again'));
    await new Promise((r) => setTimeout(r, 20));
    expect(gen.runs).toHaveLength(1);
    expect(text('dirty')).toBe('true'); // still a draft
    expect(text('first')).toBe(shown); // the last good batch stays
    expect(text('stale')).toBe('false');
    fireEvent.click(screen.getByText('fix'));
    expect(text('problems')).toBe('');
    fireEvent.click(screen.getByText('apply'));
    await waitFor(() => expect(gen.runs).toHaveLength(2));
    expect(gen.runs[1]!.req).toMatchObject({ minLength: 20, maxLength: 20 });
  });

  it('shows what only fitting can find as a message, and marks a batch stale while new inputs are pending', async () => {
    const gen = countingEngine();
    mount(gen);
    await settled();
    fireEvent.click(screen.getByText('unfittable')); // consistent, but no sentence fits
    expect(text('problems')).toBe('');
    expect(text('stale')).toBe('false'); // a draft is not pending input; it is not applied
    fireEvent.click(screen.getByText('apply'));
    expect(text('stale')).toBe('true');
    await waitFor(() => expect(text('error')).toMatch(/over the 8 maximum/));
    expect(text('stale')).toBe('false');
  });

  it('fits the kept sentence to rules no drawn sentence fits, and draws the nearest when there is none, with a warning', async () => {
    mount(countingEngine());
    await settled();
    const sentence = text('sentence');
    fireEvent.click(screen.getByText('tight')); // consistent, but no drawn sentence is 4-8 characters
    fireEvent.click(screen.getByText('apply'));
    await waitFor(() => expect(text('warnings')).toMatch(/below the 40-bit target/));
    expect(text('error')).toBe('');
    expect(text('sentence')).toBe(sentence); // kept, and fitted like any other
    fireEvent.click(screen.getByText('new-sentence'));
    await waitFor(() => expect(text('warnings')).toContain(nearestWarning()));
    expect(text('error')).toBe('');
  });

  it('runs once, for the newer inputs, when a change is applied during the debounce', async () => {
    const gen = countingEngine();
    mount(gen, memoryStore(), memoryStore(), 50);
    await settled();
    expect(gen.runs).toHaveLength(1);
    fireEvent.click(screen.getByText('again')); // a new round: the timer starts
    fireEvent.click(screen.getByText('twists3'));
    fireEvent.click(screen.getByText('apply')); // newer inputs within the 50 ms: the timer starts again for these
    expect(gen.runs).toHaveLength(1);
    await waitFor(() => expect(gen.runs).toHaveLength(2));
    expect(gen.runs[1]!.req.twists).toBe(3);
    await new Promise((r) => setTimeout(r, 80));
    expect(gen.runs).toHaveLength(2); // the round on its own never ran
  });

  it('hands the engine one mapping list for every batch until the mappings change, so the caches keyed on it hold', async () => {
    const gen = countingEngine();
    mount(gen);
    await settled();
    fireEvent.click(screen.getByText('again'));
    await waitFor(() => expect(gen.runs).toHaveLength(2));
    fireEvent.click(screen.getByText('twists3'));
    fireEvent.click(screen.getByText('apply'));
    await waitFor(() => expect(gen.runs).toHaveLength(3));
    const list = gen.runs[0]!.mappings;
    expect(gen.runs[1]!.mappings).toBe(list);
    expect(gen.runs[2]!.mappings).toBe(list); // a change that leaves the mappings alone keeps the list
    fireEvent.click(screen.getByText('disable-one'));
    fireEvent.click(screen.getByText('apply'));
    await waitFor(() => expect(gen.runs).toHaveLength(4));
    expect(gen.runs[3]!.mappings).not.toBe(list);
    expect(gen.runs[3]!.mappings).toHaveLength(list.length - 1);
  });

  it('shows Working… by the time the engine is called, so the status is painted before the thread is taken', async () => {
    const seen: string[] = [];
    mount((inputs) => {
      seen.push(text('busy') ?? '');
      return runInputs(inputs);
    });
    await settled();
    expect(seen).toEqual(['true']);
  });
});

describe('PasswordsProvider: one sentence box', () => {
  it('labels the box Generated until it is edited, Custom after, and Generated again when edited back', async () => {
    const gen = countingEngine();
    mount(gen);
    await settled();
    const drawn = text('sentence')!;
    expect(text('box')).toBe(drawn);
    expect(text('source')).toBe('drawn');

    fireEvent.click(screen.getByText('type'));
    expect(text('box')).toBe('Sally eats sweets on Sundays');
    expect(text('source')).toBe('own'); // the label follows the box at once, before Submit
    fireEvent.click(screen.getByText('apply'));
    await waitFor(() => expect(gen.runs).toHaveLength(2));
    await settled();
    expect(own(gen.runs[1]!)).toBe('Sally eats sweets on Sundays');
    expect(text('sentence')).toBe(drawn); // the generated sentence is still kept behind it
    expect(text('source')).toBe('own');

    fireEvent.click(screen.getByText('untype'));
    expect(text('source')).toBe('drawn');
    fireEvent.click(screen.getByText('apply'));
    await waitFor(() => expect(gen.runs).toHaveLength(3));
    expect(own(gen.runs[2]!)).toBeNull();
  });

  it('treats an edit that only changes spacing as the generated sentence', async () => {
    const gen = countingEngine();
    mount(gen);
    await settled();
    const drawn = text('sentence')!;
    fireEvent.click(screen.getByText('respace'));
    expect(text('box')).not.toBe(drawn); // the box keeps what was typed while it is a draft
    expect(text('source')).toBe('drawn');
    fireEvent.click(screen.getByText('apply'));
    await new Promise((r) => setTimeout(r, 20));
    expect(gen.runs).toHaveLength(1); // nothing to make again
    expect(text('box')).toBe(drawn);
    expect(text('dirty')).toBe('false');
  });

  it('generates a new sentence when the box is submitted empty', async () => {
    const gen = countingEngine();
    mount(gen);
    await settled();
    const drawn = text('sentence')!;
    fireEvent.click(screen.getByText('clear'));
    expect(text('box')).toBe('');
    expect(text('source')).toBe('');
    fireEvent.click(screen.getByText('apply'));
    await waitFor(() => expect(gen.runs).toHaveLength(2));
    expect(drawnOf(gen.runs[1]!)).toBeNull();
    expect(own(gen.runs[1]!)).toBeNull();
    await settled();
    await waitFor(() => expect(text('sentence')).not.toBe(''));
    expect(text('sentence')).not.toBe(drawn);
    expect(text('box')).toBe(text('sentence'));
    expect(text('source')).toBe('drawn');
  });

  it('replaces a custom sentence with a generated one on Generate, and keeps it through a new typing mode', async () => {
    const gen = countingEngine();
    mount(gen);
    await settled();
    fireEvent.click(screen.getByText('type'));
    fireEvent.click(screen.getByText('one-handed'));
    fireEvent.click(screen.getByText('apply'));
    await waitFor(() => expect(gen.runs).toHaveLength(2));
    await settled();
    expect(own(gen.runs[1]!)).toBe('Sally eats sweets on Sundays'); // the user's own sentence survives a new typing mode
    expect(text('box')).toBe('Sally eats sweets on Sundays');
    expect(text('source')).toBe('own');

    fireEvent.click(screen.getByText('new-sentence'));
    await waitFor(() => expect(text('source')).toBe('drawn'));
    await settled();
    expect(text('box')).toBe(text('sentence'));
    expect(own(gen.runs.at(-1)!)).toBeNull();
  });
});

describe('PasswordsProvider: inputs that go back to what is on screen within the debounce', () => {
  it('runs nothing, keeps the batch those inputs have, and is not busy', async () => {
    const gen = countingEngine();
    mount(gen, memoryStore(), memoryStore(), 50);
    await settled();
    const shown = text('first');
    expect(shown).not.toBe('');
    // A custom sentence applied, and the generated one applied back, before the timer fires.
    fireEvent.click(screen.getByText('type'));
    fireEvent.click(screen.getByText('apply'));
    expect(text('busy')).toBe('true');
    fireEvent.click(screen.getByText('untype'));
    fireEvent.click(screen.getByText('apply'));
    await new Promise((r) => setTimeout(r, 80));
    expect(gen.runs).toHaveLength(1); // the batch on screen was made from these inputs: nothing to run
    expect(text('busy')).toBe('false');
    expect(text('first')).toBe(shown);
    expect(text('error')).toBe('');
    expect(text('stale')).toBe('false');
  });
});

describe('PasswordsProvider: a batch the tab stopped in the middle of', () => {
  /** An engine that copies this tab's storage as it stands while a batch is being made: what a tab that stops there leaves behind. */
  function stoppingEngine(session: KeyValueStore) {
    const left = memoryStore();
    const runs: GenerateInputs[] = [];
    const engine: Engine = (inputs) => {
      runs.push(inputs);
      for (const key of [SESSION_KEY, RUNNING_KEY]) {
        const value = session.getItem(key);
        if (value === null) left.removeItem(key);
        else left.setItem(key, value);
      }
      return runInputs(inputs);
    };
    return { engine, left, runs };
  }

  it('is marked in this tab\'s storage while the engine has it, and the mark goes once it is made', async () => {
    const session = memoryStore();
    const { engine, left } = stoppingEngine(session);
    mount(engine, memoryStore(), session);
    await settled();
    expect(JSON.parse(left.getItem(RUNNING_KEY)!)).toBe(inputsKey({ req: defaultRequirements(), sentence: null, sentenceOptions: defaultSentenceOptions(), mappings: builtInMappings() }));
    expect(session.getItem(RUNNING_KEY)).toBeNull();
    expect(session.getItem(SESSION_KEY)).not.toBeNull();
  });

  it('is not made again on its own after a reload: the page says so with the sentence still in the box, and Refresh makes the passwords', async () => {
    const session = memoryStore();
    const { engine, left } = stoppingEngine(session);
    const { local, unmount } = mount(engine, memoryStore(), session);
    await settled();
    fireEvent.click(screen.getByText('type'));
    fireEvent.click(screen.getByText('apply'));
    await waitFor(() => expect(text('hints')).toMatch(/Sally eats sweets on Sundays/));
    unmount();
    // `left` is the tab's storage as the second batch began: the applied sentence, the batch before it, and the mark.
    expect(JSON.parse(left.getItem(SESSION_KEY)!).edited).toBe('Sally eats sweets on Sundays');
    expect(left.getItem(RUNNING_KEY)).toContain('Sally eats sweets on Sundays');

    for (let reload = 0; reload < 2; reload++) {
      const gen = countingEngine();
      const again = mount(gen, local, left);
      await waitFor(() => expect(text('error')).toBe(UNFINISHED));
      expect(gen.runs).toHaveLength(0);
      expect(text('busy')).toBe('false');
      expect(text('first')).toBe('');
      expect(text('box')).toBe('Sally eats sweets on Sundays');
      expect(text('source')).toBe('own');
      again.unmount();
    }

    const gen = countingEngine();
    mount(gen, local, left);
    await waitFor(() => expect(text('error')).toBe(UNFINISHED));
    fireEvent.click(screen.getByText('again'));
    await settled();
    expect(gen.runs).toHaveLength(1);
    expect(own(gen.runs[0]!)).toBe('Sally eats sweets on Sundays');
    expect(text('error')).toBe('');
    expect(left.getItem(RUNNING_KEY)).toBeNull();
  });

  it('is made when the inputs are no longer the ones it stopped on', async () => {
    const session = memoryStore();
    const { engine, left } = stoppingEngine(session);
    const { unmount } = mount(engine, memoryStore(), session);
    await settled();
    fireEvent.click(screen.getByText('type'));
    fireEvent.click(screen.getByText('apply'));
    await waitFor(() => expect(text('hints')).toMatch(/Sally eats sweets on Sundays/));
    unmount();
    // The same tab, with other settings saved since (another tab's): not the batch that was under way.
    const other = memoryStore();
    saveSettings(other, { ...loadSettings(memoryStore()), req: { ...defaultRequirements(), twists: 3 } });
    const gen = countingEngine();
    mount(gen, other, left);
    await settled();
    expect(gen.runs).toHaveLength(1);
    expect(text('error')).toBe('');
    expect(left.getItem(RUNNING_KEY)).toBeNull();
  });

  it('does not stand in the way of Refresh when the batch restored on screen is whole', async () => {
    const { local, session, unmount } = mount(countingEngine());
    await settled();
    const shown = text('first');
    unmount();
    // A mark for the very inputs on screen: the tab stopped during a Refresh of this batch.
    session.setItem(RUNNING_KEY, JSON.stringify(loadSession(session)!.key));
    const gen = countingEngine();
    mount(gen, local, session);
    await settled();
    expect(text('first')).toBe(shown);
    expect(gen.runs).toHaveLength(0);
    fireEvent.click(screen.getByText('again'));
    await waitFor(() => expect(gen.runs).toHaveLength(1));
    await settled();
    expect(text('error')).toBe('');
    expect(session.getItem(RUNNING_KEY)).toBeNull();
  });
});

describe('PasswordsProvider: a contradictory requirement set', () => {
  function Shown() {
    const p = usePasswords();
    return (
      <>
        <button onClick={() => p.apply()}>apply</button>
        <button onClick={() => p.setReq({ ...p.draft.req, twists: 1 })}>edit</button>
        <pre data-testid="applied">{JSON.stringify(p.applied.req)}</pre>
        <output data-testid="notice">{p.notice ?? ''}</output>
      </>
    );
  }
  it('saved before this check existed, is repaired on load, keeping every other setting, and says what was reset until the next submit', async () => {
    const local = memoryStore();
    local.setItem(REQUIREMENTS_KEY, JSON.stringify({ ...defaultRequirements(), version: 2, minLength: 40, maxLength: 32, twists: 3, allowSpaces: false, separator: ' ' }));
    const gen = countingEngine();
    render(
      <PasswordsProvider engine={gen} local={local} session={memoryStore()} debounceMs={0}>
        <Shown />
      </PasswordsProvider>,
    );
    const applied = JSON.parse(screen.getByTestId('applied').textContent!);
    expect(applied).toMatchObject({ twists: 3, allowSpaces: false, maxLength: 32, minLength: defaultRequirements().minLength, separator: 'auto' });
    expect(screen.getByTestId('notice').textContent).toBe('Some saved settings could not be used, so they are back to their defaults: minimum length, separator.');
    // It generates from the repaired set, never from the contradiction, and saves the repair.
    await waitFor(() => expect(gen.runs).toHaveLength(1));
    expect(gen.runs[0]!.req).toEqual(expect.objectContaining({ minLength: defaultRequirements().minLength, separator: 'auto' }));
    await waitFor(() => expect(savedConfig(local).rules['min-length']).toBe(defaultRequirements().minLength));
    for (const key of EARLIER_KEYS) expect(local.getItem(key)).toBeNull(); // moved into the configuration
    fireEvent.click(screen.getByText('edit'));
    fireEvent.click(screen.getByText('apply'));
    expect(screen.getByTestId('notice').textContent).toBe('');
  });
});

/** A store whose writes can be made to fail, as a full or blocked storage does after a successful start. */
function failingStore() {
  const inner = memoryStore();
  const store = {
    fail: new Set<string>(),
    getItem: (key: string) => inner.getItem(key),
    setItem: (key: string, value: string) => {
      if (store.fail.has(key) || store.fail.has('*')) throw new DOMException('full', 'QuotaExceededError');
      inner.setItem(key, value);
    },
    removeItem: (key: string) => inner.removeItem(key),
  };
  return store;
}

const READING = { label: 'strong', crackTime: 'centuries', fill: 100, guessesLog10: 20, score: 4, estimator: 'zxcvbn 4.4.2, offline slow hashing (10^4 guesses/s)', checkedAt: '2026-10-20T00:00:00.000Z' } as const;

function StoreProbe() {
  const p = usePasswords();
  const first = p.outcome?.ok ? p.outcome.suggestions[0] : undefined;
  const [refused, setRefused] = useState('');
  return (
    <div>
      <output data-testid="busy">{String(p.busy)}</output>
      <output data-testid="first">{first?.password ?? ''}</output>
      <output data-testid="sentence">{p.generated?.words.join(' ') ?? ''}</output>
      <output data-testid="selected">{p.selected.map((e) => e.password).join('|')}</output>
      <output data-testid="readings">{p.selected.map((e) => e.zxcvbn?.label ?? '-').join('|')}</output>
      <output data-testid="list">{p.persistence.list}</output>
      <output data-testid="session">{p.persistence.session}</output>
      <output data-testid="settings">{p.persistence.settings}</output>
      <output data-testid="practice">{p.practice ? `${p.practice.password}/${p.practice.hint}` : ''}</output>
      <output data-testid="epoch">{p.sessionEpoch}</output>
      <output data-testid="refused">{refused}</output>
      <button onClick={() => first && p.addSelected(first)}>add</button>
      <button onClick={() => setRefused(p.addSelected({ password: 'dragon', hint: '' }).problem ?? '')}>add-common</button>
      <button onClick={() => p.selected[0] && p.removeSelected(p.selected[0].password)}>remove</button>
      <button onClick={() => p.setReq({ ...p.draft.req, twists: 3 })}>twists3</button>
      <button onClick={p.apply}>apply</button>
      <button onClick={p.clearSelected}>clear</button>
      <button onClick={p.retrySaving}>retry</button>
      <button onClick={p.forgetSession}>forget</button>
      <button onClick={() => first && p.practise(first)}>practise</button>
    </div>
  );
}

const mountStores = (local: KeyValueStore, session: KeyValueStore, extra: { zxcvbn?: ZxcvbnCheck; persistSecrets?: boolean } = {}) =>
  render(
    <PasswordsProvider engine={countingEngine()} local={local} session={session} debounceMs={0} zxcvbn={extra.zxcvbn ?? (() => Promise.resolve({ ...READING }))} persistSecrets={extra.persistSecrets ?? true}>
      <StoreProbe />
    </PasswordsProvider>,
  );

describe('PasswordsProvider: what is kept, and saying so', () => {
  it('says My list failed to save when a write fails after a good start, keeps the entry in memory, and saves it on Try again', async () => {
    const local = failingStore();
    mountStores(local, memoryStore());
    await settled();
    expect(text('list')).toBe('saved');
    local.fail.add(SELECTED_KEY);
    fireEvent.click(screen.getByText('add'));
    expect(text('selected')).toBe(text('first')); // still on screen, to copy
    expect(text('list')).toBe('failed');
    expect(local.getItem(SELECTED_KEY)).toBeNull();
    local.fail.clear();
    fireEvent.click(screen.getByText('retry'));
    await waitFor(() => expect(text('list')).toBe('saved'));
    expect(JSON.parse(local.getItem(SELECTED_KEY)!).map((e: { password: string }) => e.password)).toEqual([text('first')]);
  });

  it.each(['remove', 'clear'])('replays a failed %s and keeps another tab’s later addition', async (action) => {
    const local = failingStore();
    const kept = { password: 'kept;one', hint: 'kept one', zxcvbn: READING };
    local.setItem(SELECTED_KEY, JSON.stringify([kept]));
    mountStores(local, memoryStore());
    await settled();
    local.fail.add(SELECTED_KEY);
    fireEvent.click(screen.getByText(action));
    expect(text('selected')).toBe('');
    expect(text('list')).toBe('failed');
    local.fail.clear();
    local.setItem(SELECTED_KEY, JSON.stringify([kept, { ...kept, password: 'other;tab' }]));
    fireEvent.click(screen.getByText('retry'));
    expect(text('selected')).toBe('other;tab');
    expect(text('list')).toBe('saved');
    expect(JSON.parse(local.getItem(SELECTED_KEY)!)).toEqual([{ ...kept, password: 'other;tab' }]);
  });

  it('says the settings and the session failed to save', async () => {
    const local = failingStore();
    const session = failingStore();
    mountStores(local, session);
    await settled();
    expect(text('settings')).toBe('saved');
    expect(text('session')).toBe('saved');
    local.fail.add(CONFIG_KEY);
    session.fail.add('*');
    fireEvent.click(screen.getByText('twists3'));
    fireEvent.click(screen.getByText('apply'));
    await waitFor(() => expect(text('settings')).toBe('failed'));
    await waitFor(() => expect(text('session')).toBe('failed'));
    local.fail.clear();
    session.fail.clear();
    fireEvent.click(screen.getByText('retry'));
    await waitFor(() => expect(text('settings')).toBe('saved'));
    await waitFor(() => expect(text('session')).toBe('saved'));
  });

  it('on a shared origin removes a session an earlier version stored, as well as the list', async () => {
    const local = memoryStore();
    const session = memoryStore();
    local.setItem(SELECTED_KEY, JSON.stringify([{ password: 'old;one', hint: 'old one', addedAt: '2026-10-15T00:00:00.000Z' }]));
    session.setItem(SESSION_KEY, JSON.stringify({ key: 'k', round: 0, sentence: 'my old secret sentence', outcome: null }));
    mountStores(local, session, { persistSecrets: false });
    await settled();
    expect(local.getItem(SELECTED_KEY)).toBeNull();
    expect(session.getItem(SESSION_KEY)).toBeNull();
    expect(text('list')).toBe('visit-only');
    expect(text('session')).toBe('visit-only');
  });

  it('makes each change to the list as stored, so two tabs adding at once both keep their entry', async () => {
    const local = memoryStore();
    mountStores(local, memoryStore());
    await settled();
    // Another tab adds an entry after this one loaded the list.
    local.setItem(SELECTED_KEY, JSON.stringify([{ password: 'other;tab', hint: 'other tab', addedAt: '2026-10-15T00:00:00.000Z', zxcvbn: READING }]));
    fireEvent.click(screen.getByText('add'));
    const stored = JSON.parse(local.getItem(SELECTED_KEY)!).map((e: { password: string }) => e.password);
    expect(stored).toEqual(['other;tab', text('first')]);
    expect(text('selected')).toBe(`other;tab|${text('first')}`);
  });

  it("follows another tab's change to the list in this browser's localStorage", async () => {
    localStorage.clear();
    mountStores(localStorage, memoryStore());
    await settled();
    const value = JSON.stringify([{ password: 'from;elsewhere', hint: 'from elsewhere', addedAt: '2026-10-15T00:00:00.000Z', zxcvbn: READING }]);
    localStorage.setItem(SELECTED_KEY, value);
    act(() => void window.dispatchEvent(new StorageEvent('storage', { key: SELECTED_KEY, newValue: value, storageArea: localStorage })));
    expect(text('selected')).toBe('from;elsewhere');
    localStorage.clear();
  });

  it("keeps the zxcvbn reading with an entry when it is added, so a reload never works it out again", async () => {
    const local = memoryStore();
    const check = vi.fn(() => Promise.resolve({ ...READING }));
    const { unmount } = mountStores(local, memoryStore(), { zxcvbn: check });
    await settled();
    fireEvent.click(screen.getByText('add'));
    await waitFor(() => expect(text('readings')).toBe('strong'));
    expect(check).toHaveBeenCalledTimes(1);
    expect(JSON.parse(local.getItem(SELECTED_KEY)!)[0].zxcvbn).toEqual(READING);
    unmount();
    const again = vi.fn(() => Promise.resolve({ ...READING }));
    mountStores(local, memoryStore(), { zxcvbn: again });
    await settled();
    expect(text('readings')).toBe('strong');
    expect(again).not.toHaveBeenCalled();
  });

  it('works out the reading once for an entry saved before readings existed', async () => {
    const local = memoryStore();
    local.setItem(SELECTED_KEY, JSON.stringify([{ password: 'old;one', hint: 'old one', addedAt: '2026-10-15T00:00:00.000Z' }]));
    const check = vi.fn(() => Promise.resolve({ ...READING, label: 'good' as const }));
    mountStores(local, memoryStore(), { zxcvbn: check });
    await waitFor(() => expect(text('readings')).toBe('good'));
    expect(check).toHaveBeenCalledWith('old;one');
    expect(JSON.parse(local.getItem(SELECTED_KEY)!)[0].zxcvbn.label).toBe('good');
  });

  it('refuses a common password for My list, with the reason', async () => {
    mountStores(memoryStore(), memoryStore());
    await settled();
    fireEvent.click(screen.getByText('add-common'));
    expect(text('refused')).toMatch(/^Not allowed: number \d+ of the 10,001 most common passwords/);
    expect(text('selected')).toBe('');
  });

  it('forgets the session: a new sentence and batch, the stored session replaced, the practice target dropped; the list stays', async () => {
    const local = memoryStore();
    const session = memoryStore();
    mountStores(local, session);
    await settled();
    fireEvent.click(screen.getByText('add'));
    fireEvent.click(screen.getByText('practise'));
    expect(text('practice')).not.toBe('');
    const before = text('sentence');
    const listed = text('selected');
    fireEvent.click(screen.getByText('forget'));
    expect(text('practice')).toBe('');
    expect(text('epoch')).toBe('1');
    await waitFor(() => expect(text('sentence')).not.toBe(''));
    await settled();
    expect(text('sentence')).not.toBe(before);
    expect(loadSession(session)?.generated?.words.join(' ')).toBe(text('sentence'));
    expect(text('selected')).toBe(listed);
  });
});
