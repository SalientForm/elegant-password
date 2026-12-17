// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { App } from './App';
import { relevantTo } from './components/TwistsPanel';
import { dismissSlow, reportSlow } from './state/slow';
import { CONFIG_KEY, loadSettings, saveSettings } from './state/configStore';
import { DEFAULT_REQUIREMENTS } from './lib/generate';
import { DEFAULT_SENTENCE_OPTIONS } from './lib/fromSentence';
import { DEFAULT_MAPPING_SETTINGS } from './lib/mappingSettings';
import { profileValues } from './lib/modeProfiles';
import { FIT_FIXES_DEFAULTS } from './lib/fitFixes';
import { MEDIUM, NARROW, PHONE } from './components/controls';

/** The settings saved in this browser (one configuration, src/state/configStore.ts), in the engine's terms. */
const saved = () => loadSettings(window.localStorage);

afterEach(cleanup);

// Which fixes are found is checked here, not how fast: a search cut short by a loaded machine would find fewer.
FIT_FIXES_DEFAULTS.budgetMs = 60_000;
beforeEach(() => {
  Object.defineProperty(navigator, 'locks', { configurable: true, value: { request: async (_key: string, work: () => void) => work() } });
  window.localStorage.clear();
  window.sessionStorage.clear();
  window.location.hash = '';
});

const cards = () => screen.getAllByRole('article');

/**
 * Empties Symbols (a symbol is required, so the bar names a problem), presses Show as many times as asked, then
 * types in the field Show put focus in: the page is drawn again, and focus has to stay where the typing is.
 */
async function typeAfterShow(times = 1) {
  const symbols = screen.getByRole('textbox', { name: 'Symbols', hidden: true }); // its column may be the shrunken one
  fireEvent.change(symbols, { target: { value: '' } });
  for (let i = 0; i < times; i++) {
    symbols.blur();
    fireEvent.click(within(screen.getByRole('region', { name: 'Unapplied changes' })).getByRole('button', { name: 'Show' }));
    await waitFor(() => expect(document.activeElement).toBe(symbols));
  }
  fireEvent.change(symbols, { target: { value: 'a' } });
  await new Promise((r) => setTimeout(r, 50));
  expect(document.activeElement, 'focus stays in the field being typed in').toBe(symbols);
}

describe('App', () => {
  it('shows suggestions, lets one be added to the list, and keeps both across a reload', { timeout: 30_000 }, async () => {
    const first = render(<App />);
    await waitFor(() => expect(cards().length).toBeGreaterThan(0), { timeout: 10_000 });
    const card = cards()[0]!;
    const password = within(card).getByText((_, el) => el?.classList.contains('password') === true).textContent!;
    fireEvent.click(within(card).getByRole('button', { name: 'Add' }));
    const list = screen.getByRole('list', { name: 'My passwords' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(1);
    expect(list.textContent).toContain(password);
    expect(list.textContent).toMatch(/Hint:/);
    expect(within(card).getByRole('button', { name: 'Added' })).toBeTruthy();
    const passwords = cards().map((c) => within(c).getByText((_, el) => el?.classList.contains('password') === true).textContent);

    first.unmount();
    render(<App />);
    await waitFor(() => expect(cards().length).toBe(passwords.length));
    const again = cards().map((c) => within(c).getByText((_, el) => el?.classList.contains('password') === true).textContent);
    expect(again).toEqual(passwords);
    expect(within(screen.getByRole('list', { name: 'My passwords' })).getAllByRole('listitem')).toHaveLength(1);
  });

  it('has one sentence box and no sentence tabs, with the fitting options in a card of their own', async () => {
    render(<App />);
    expect(screen.queryAllByRole('tab')).toHaveLength(0);
    const box = screen.getByLabelText('Sentence') as HTMLTextAreaElement;
    expect(box.disabled).toBe(false); // typed in before anything is generated, too
    const fitting = screen.getByRole('region', { name: 'Fitting the sentence' });
    expect(fitting.closest('.sidebar')).toBeTruthy(); // in the Options column
    expect(within(fitting).getByLabelText('Shrink words of')).toBeTruthy();
    await waitFor(() => expect(screen.getByTestId('sentence-source').textContent).toBe('Generated'), { timeout: 10_000 });
    expect(box.getAttribute('aria-describedby')).toBe('sentence-source');
  });

  it('shows slow work as a floating error on any page until it is dismissed', async () => {
    render(<App />);
    await act(async () => {
      reportSlow('Making passwords', 2500);
      await Promise.resolve();
    });
    const notice = screen.getByRole('region', { name: 'Slow work' });
    expect(within(notice).getByRole('alert').textContent).toMatch(/^Making passwords took 2\.5 s, over the 2\.0 s/);
    await act(async () => {
      fireEvent.click(within(notice).getByRole('button', { name: 'Dismiss' }));
      await Promise.resolve();
    });
    expect(screen.queryByRole('region', { name: 'Slow work' })).toBeNull();
    dismissSlow();
  });
});

describe('App: typing mode', () => {
  const passwordsShown = () => cards().map((c) => within(c).getByText((_, el) => el?.classList.contains('password') === true).textContent!);
  const checkbox = (name: string) => screen.getByRole('checkbox', { name }) as HTMLInputElement;

  it('has Typing mode at the top of the Presets card, first in the options column, that previews every difficulty at once, fills in its options as a draft, and is remembered once submitted', { timeout: 30_000 }, async () => {
    const first = render(<App />);
    await waitFor(() => expect(cards().length).toBeGreaterThan(0), { timeout: 10_000 });
    const card = screen.getByRole('region', { name: 'Typing mode' });
    const presets = screen.getByRole('region', { name: 'Presets' });
    expect(presets.parentElement!.className).toBe('sidebar');
    expect(presets.parentElement!.firstElementChild).toBe(presets);
    expect(presets.querySelector('section')).toBe(card); // first in the card
    const modes = within(card).getAllByRole('button').map((b) => b.textContent);
    expect(modes).toEqual(['Two-finger', 'Ten-finger', 'One-handed', 'Minimal-quick']);
    expect(within(card).getByRole('button', { name: 'Ten-finger' }).getAttribute('aria-pressed')).toBe('true');

    const passwords = passwordsShown();
    fireEvent.click(within(card).getByRole('button', { name: 'One-handed' }));
    expect(within(card).getByRole('button', { name: 'One-handed' }).getAttribute('aria-pressed')).toBe('true');
    expect(within(card).getByText(/holds Shift too/)).toBeTruthy();
    // Every card's D badge is now the one-handed score of its password (the cards stay the same passwords).
    expect([...passwordsShown()].sort()).toEqual([...passwords].sort());
    for (const c of cards()) expect(within(c).getByText(/^Difficulty \d+$/).getAttribute('aria-label')).toMatch(/^Difficulty \d+, \w+ \(one-handed\)$/);
    // Opened, a card's table is the one-handed rubric, with the one-hand Shift criterion.
    fireEvent.click(within(cards()[0]!).getByRole('button', { name: /why/i }));
    expect(within(cards()[0]!).getByText('One-hand Shift')).toBeTruthy();
    expect(within(cards()[0]!).getByRole('heading', { name: /Difficulty score: \d+ \/ 100 \(\w+\), one-handed/ })).toBeTruthy();
    // The mode is a draft that brought its options with it: nothing is saved, the form shows them, and the bar floats.
    const bar = screen.getByRole('region', { name: 'Unapplied changes' });
    expect(window.localStorage.getItem(CONFIG_KEY)).not.toBeNull();
    expect(saved().typingMode).toBe('ten-finger');
    expect(screen.getByRole('button', { name: 'Strict' }).getAttribute('aria-pressed')).toBe('true');
    expect(checkbox('Keep Shift within reach').checked).toBe(true);
    expect(screen.getByRole('button', { name: 'Space' }).getAttribute('aria-pressed')).toBe('true');
    expect(within(card).queryByRole('button', { name: /\(changed\)$/ })).toBeNull(); // the options are the mode's
    expect(screen.queryByRole('button', { name: /^Put back/ })).toBeNull();
    // Discard reverts the mode and its options together.
    fireEvent.click(within(bar).getByRole('button', { name: 'Discard' }));
    expect(within(card).getByRole('button', { name: 'Ten-finger' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('button', { name: 'Balanced' }).getAttribute('aria-pressed')).toBe('true');
    expect(checkbox('Keep Shift within reach').checked).toBe(false);
    for (const c of cards()) expect(within(c).getByText(/^Difficulty \d+$/).getAttribute('aria-label')).toMatch(/\(ten-finger\)$/);
    // Submit applies both and regenerates with the mode's options.
    fireEvent.click(within(card).getByRole('button', { name: 'One-handed' }));
    fireEvent.click(screen.getByRole('button', { name: 'Submit changes' }));
    await waitFor(() => expect(saved().typingMode).toBe('one-handed'));
    expect(saved().req).toMatchObject({ comfort: 'strict', shiftReach: true, separator: ' ', shorthand: 1, madeUp: 0 });
    await waitFor(() => expect(passwordsShown()).not.toEqual(passwords), { timeout: 10_000 });
    // An option changed against the mode leaves it picked, marked as changed, and says so beside the option and the
    // swaps, each with a button that puts it back.
    fireEvent.click(screen.getByRole('button', { name: 'Balanced' }));
    const changedMode = within(card).getByRole('button', { name: 'One-handed (changed)' });
    expect(changedMode.getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByText('One-handed sets this to Strict.')).toBeTruthy();
    expect(screen.getAllByRole('button', { name: /^Put back/ }).map((b) => b.getAttribute('aria-label'))).toEqual(["Put back Typing comfort to One-handed's"]);
    for (const c of cards()) expect(within(c).getByText(/^Difficulty \d+$/).getAttribute('aria-label')).toMatch(/\(one-handed\)$/); // still scored for it
    fireEvent.click(screen.getByRole('button', { name: "Put back Typing comfort to One-handed's" }));
    expect(screen.getByRole('button', { name: 'Strict' }).getAttribute('aria-pressed')).toBe('true');
    expect(within(card).getByRole('button', { name: 'One-handed' })).toBeTruthy();
    expect(screen.queryByText(/sets this to/)).toBeNull();
    expect(screen.queryByRole('region', { name: 'Unapplied changes' })).toBeNull(); // back to what is applied

    // Applied, the changed mode is saved as it is and reopens marked the same way.
    fireEvent.click(screen.getByRole('button', { name: 'Balanced' }));
    fireEvent.click(screen.getByRole('button', { name: 'Submit changes' }));
    await waitFor(() => expect(saved().req.comfort).toBe('balanced'));
    expect(saved().typingMode).toBe('one-handed');

    first.unmount();
    render(<App />);
    const again = screen.getByRole('region', { name: 'Typing mode' });
    expect(within(again).getByRole('button', { name: 'One-handed (changed)' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('button', { name: 'Balanced' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByText('One-handed sets this to Strict.')).toBeTruthy();
  });

  it('disables the options a mode has no use for, with the reason, until the mode changes', { timeout: 30_000 }, async () => {
    render(<App />);
    await waitFor(() => expect(cards().length).toBeGreaterThan(0), { timeout: 10_000 });
    fireEvent.click(screen.getByRole('button', { name: 'Two-finger' }));
    expect(checkbox('Avoid pinky stretches').disabled).toBe(true);
    expect(checkbox('Avoid pinky stretches').checked).toBe(false);
    expect(screen.getByText('Two index fingers have no pinky to stretch.')).toBeTruthy();
    expect(checkbox('Ease awkward words with deliberate swaps').disabled).toBe(true);
    expect(screen.getByText(/are for ten fingers on the home row/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Space' }).getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(within(screen.getByRole('region', { name: 'Unapplied changes' })).getByRole('button', { name: 'Discard' }));
    expect(checkbox('Avoid pinky stretches').disabled).toBe(false);
    expect(checkbox('Avoid pinky stretches').checked).toBe(true);
    expect(screen.queryByText('Two index fingers have no pinky to stretch.')).toBeNull();
  });
});

describe('App: apply changes', () => {
  const passwordsShown = () => cards().map((c) => within(c).getByText((_, el) => el?.classList.contains('password') === true).textContent);

  it('floats an apply bar only while there are unapplied changes, and applies on request', { timeout: 30_000 }, async () => {
    render(<App />);
    await waitFor(() => expect(cards().length).toBeGreaterThan(0), { timeout: 10_000 });
    expect(screen.queryByRole('region', { name: 'Unapplied changes' })).toBeNull();
    const before = passwordsShown();

    fireEvent.click(screen.getByRole('button', { name: 'Strict' }));
    const bar = screen.getByRole('region', { name: 'Unapplied changes' });
    expect(bar).toBeTruthy();
    // Nothing applied yet: same passwords, nothing saved.
    expect(passwordsShown()).toEqual(before);
    expect(saved().req.comfort).toBe('balanced');

    fireEvent.click(within(bar).getByRole('button', { name: 'Discard' }));
    expect(screen.queryByRole('region', { name: 'Unapplied changes' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Strict' }).getAttribute('aria-pressed')).toBe('false');

    fireEvent.click(screen.getByRole('button', { name: 'Strict' }));
    fireEvent.click(screen.getByRole('button', { name: 'Submit changes' }));
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Unapplied changes' })).toBeNull());
    await waitFor(() => expect(passwordsShown()).not.toEqual(before), { timeout: 10_000 });
    expect(saved().req.comfort).toBe('strict');
  });

  it('treats a site preset and pasted rules as a draft: nothing is saved until submitted, and Discard undoes them', { timeout: 30_000 }, async () => {
    render(<App />);
    await waitFor(() => expect(cards().length).toBeGreaterThan(0), { timeout: 10_000 });

    fireEvent.click(screen.getByRole('button', { name: /No spaces/ }));
    const bar = screen.getByRole('region', { name: 'Unapplied changes' });
    expect(saved().req.allowSpaces).toBe(true);
    fireEvent.click(within(bar).getByRole('button', { name: 'Discard' }));
    expect(screen.getByRole('button', { name: /Typical site/ }).getAttribute('aria-pressed')).toBe('true');

    const box = screen.getByRole('textbox', { name: "The site's password rules" });
    fireEvent.paste(box);
    fireEvent.change(box, { target: { value: 'Password must be 14-40 characters and contain at least 2 numbers.' } });
    expect(screen.getByRole('region', { name: 'Unapplied changes' })).toBeTruthy();
    expect(saved().req).toMatchObject({ minLength: 12, maxLength: 32, minDigits: 1 });
    fireEvent.click(screen.getByRole('button', { name: 'Submit changes' }));
    await waitFor(() => expect(saved().req).toMatchObject({ minLength: 14, maxLength: 40, minDigits: 2 }));
    expect(screen.queryByRole('region', { name: 'Unapplied changes' })).toBeNull();
  });

  it('blocks Submit and Refresh while the rules contradict themselves, keeps the last passwords, and shows where to fix it', { timeout: 30_000 }, async () => {
    render(<App />);
    await waitFor(() => expect(cards().length).toBeGreaterThan(0), { timeout: 10_000 });
    const before = passwordsShown();
    fireEvent.change(screen.getByRole('textbox', { name: 'Symbols' }), { target: { value: '' } });
    const bar = screen.getByRole('region', { name: 'Unapplied changes' });
    expect((within(bar).getByRole('button', { name: 'Submit changes' }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole('button', { name: 'Refresh' }) as HTMLButtonElement).disabled).toBe(true);
    expect(within(bar).getByRole('alert').textContent).toMatch(/A symbol is required, but no symbols are allowed/);
    fireEvent.keyDown(window, { key: 'Enter', ctrlKey: true });
    await new Promise((r) => setTimeout(r, 200));
    expect(passwordsShown()).toEqual(before);
    expect(saved().req.allowedSymbols).not.toBe('');
    // "Show" puts focus on the first field at fault.
    fireEvent.click(within(bar).getByRole('button', { name: 'Show' }));
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('textbox', { name: 'Symbols' })));
    // Corrected, it submits.
    fireEvent.click(screen.getByRole('checkbox', { name: 'Symbols' }));
    fireEvent.click(screen.getByRole('button', { name: 'Submit changes' }));
    await waitFor(() => expect(saved().req).toMatchObject({ allowedSymbols: '', minSymbols: 0 }));
    await waitFor(() => expect(passwordsShown()).not.toEqual(before), { timeout: 10_000 });
  });

  it('leaves focus in the field Show put it in while that field is typed in, however often Show was pressed', { timeout: 30_000 }, async () => {
    render(<App />);
    await waitFor(() => expect(cards().length).toBeGreaterThan(0), { timeout: 10_000 });
    await typeAfterShow(2);
  });

  it('turns a typed sentence into passwords when applied, and keeps them across a reload', { timeout: 30_000 }, async () => {
    const first = render(<App />);
    await waitFor(() => expect(cards().length).toBeGreaterThan(0), { timeout: 10_000 });
    fireEvent.change(screen.getByLabelText('Sentence'), { target: { value: 'Sally eats sweets on Sundays' } });
    fireEvent.click(screen.getByRole('button', { name: 'Submit changes' }));
    // Open the first card's "Why?": it shows the hint, the sentence itself.
    await waitFor(() => {
      const c = cards()[0]!;
      const why = within(c).queryByRole('button', { name: 'Why?' });
      if (why) fireEvent.click(why);
      expect(within(c).getByText(/Sally eats sweets on Sundays/)).toBeTruthy();
    }, { timeout: 10_000 });
    const shown = passwordsShown();
    first.unmount();
    render(<App />);
    await waitFor(() => expect(cards().length).toBe(shown.length));
    expect(passwordsShown()).toEqual(shown);
    expect((screen.getByLabelText('Sentence') as HTMLTextAreaElement).value).toBe('Sally eats sweets on Sundays');
    expect(screen.getByTestId('sentence-source').textContent).toBe('Custom');
  });
});

describe('App: order and pages', () => {
  const scores = () => cards().map((c) => Number(within(c).getByText(/^Difficulty \d+$/).textContent!.match(/\d+/)![0]));
  const bits = () => cards().map((c) => Number(within(c).getByText(/^Strength \d+$/).textContent!.match(/\d+/)![0]));

  it('orders by difficulty by default, and by strength or memorability on request', { timeout: 30_000 }, async () => {
    render(<App />);
    await waitFor(() => expect(cards().length).toBeGreaterThan(0), { timeout: 10_000 });
    const easy = scores();
    expect([...easy].sort((a, b) => a - b)).toEqual(easy);
    expect(screen.getByRole('button', { name: 'Difficulty' }).getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'Strength' }));
    const strong = bits();
    expect([...strong].sort((a, b) => b - a)).toEqual(strong);
    expect(JSON.parse(window.localStorage.getItem('elegant-passwords:sort:v1')!)).toBe('strength');
    fireEvent.click(screen.getByRole('button', { name: 'Memorability' }));
    const memo = cards().map((c) => Number(within(c).getByText(/^Memorability \d+$/).textContent!.match(/\d+/)![0]));
    expect([...memo].sort((a, b) => b - a)).toEqual(memo);
  });

  it('shows the batch\'s one sentence in the box, whatever the order', async () => {
    render(<App />);
    await waitFor(() => expect(cards().length).toBeGreaterThan(0), { timeout: 10_000 });
    const shown = (screen.getByTestId('sentence') as HTMLTextAreaElement).value;
    expect(screen.queryByText('Fast to type')).toBeNull(); // every "Why?" starts closed
    const hints = () =>
      cards().map((c) => {
        const why = within(c).queryByRole('button', { name: 'Why?' });
        if (why) fireEvent.click(why); // a card keeps its own open state when the order changes
        return within(c).getByText((_, el) => el?.classList.contains('hint-line') === true).textContent!.replace('Hint: ', '');
      });
    expect(new Set(hints())).toEqual(new Set([shown])); // every card is built from it
    const before = cards().map((c) => within(c).getByText((_, el) => el?.classList.contains('password') === true).textContent);
    for (const order of ['Strength', 'Memorability', 'Difficulty']) {
      fireEvent.click(screen.getByRole('button', { name: order }));
      expect((screen.getByTestId('sentence') as HTMLTextAreaElement).value).toBe(shown); // the order never changes it
      expect(new Set(hints())).toEqual(new Set([shown]));
      const now = cards().map((c) => within(c).getByText((_, el) => el?.classList.contains('password') === true).textContent);
      expect([...now].sort()).toEqual([...before].sort()); // the same cards, only reordered
    }
  });

  it('greys the swaps a generated sentence cannot use, as it does for a custom one', { timeout: 30_000 }, async () => {
    render(<App />);
    await waitFor(() => expect(cards().length).toBeGreaterThan(0), { timeout: 10_000 });
    const words = (screen.getByTestId('sentence') as HTMLTextAreaElement).value.toLowerCase();
    const swaps = screen.getAllByRole('button', { name: /^[a-z]+→/ }) as HTMLButtonElement[];
    const greyed = swaps.filter((b) => b.disabled);
    expect(greyed.length).toBeGreaterThan(0); // a few words never hold every swap's letters
    const canApply = relevantTo(words.split(' '), DEFAULT_REQUIREMENTS.easeSwaps);
    for (const b of swaps) {
      const from = b.textContent!.split('→')[0]!;
      expect(b.disabled).toBe(!canApply({ from })); // greyed exactly when its letters cannot come together in a word as fitting types it
      if (words.includes(from)) expect(b.disabled).toBe(false); // side by side in the sentence as written: never greyed
    }
    expect(screen.getByText('A greyed swap\'s letters are not in the sentence, so it cannot apply.')).toBeTruthy();
  });

  it('when no passwords can be made, says why and lists the changes that would make some', { timeout: 30_000 }, async () => {
    // 4 uppercase letters and 4 digits fit in 10 characters on paper; even the nearest sentence, compressed, makes 11.
    const tight = { ...DEFAULT_REQUIREMENTS, minLength: 8, maxLength: 10, minUppercase: 4, minDigits: 4, minSymbols: 0, allowSpaces: false };
    saveSettings(window.localStorage, { req: { ...tight, ...profileValues('ten-finger', tight) }, sentenceOptions: DEFAULT_SENTENCE_OPTIONS, mappingSettings: DEFAULT_MAPPING_SETTINGS, typingMode: 'ten-finger' });
    render(<App />);
    const error = await screen.findByText(/^Even compressed, the sentence makes 11 characters, over the 10 maximum\./, {}, { timeout: 10_000 });
    const box = error.closest('[role="alert"]') as HTMLElement;
    expect(within(box).getByText('Any one of these makes passwords:')).toBeTruthy();
    const fixes = within(box).getAllByRole('listitem').map((li) => li.textContent);
    expect(fixes).toContain('Set the separator to none.');
    expect(fixes).toContain('Raise the maximum length to 11.');
    expect(screen.queryAllByRole('article')).toEqual([]);
  });

  it('keeps the sentence when Refresh makes new passwords; only Generate beside the sentence draws a new one', { timeout: 30_000 }, async () => {
    render(<App />);
    await waitFor(() => expect(cards().length).toBeGreaterThan(0), { timeout: 10_000 });
    const sentence = () => (screen.getByTestId('sentence') as HTMLTextAreaElement).value;
    const passwords = () => cards().map((c) => within(c).getByText((_, el) => el?.classList.contains('password') === true).textContent).join('|');
    const shown = sentence();
    const before = passwords();
    const refresh = screen.getByRole('button', { name: 'Refresh' });
    expect(refresh.textContent).toBe(''); // an icon, named by its label
    fireEvent.click(refresh);
    await waitFor(() => expect(passwords()).not.toBe(before), { timeout: 10_000 });
    expect(sentence()).toBe(shown);
    const generate = screen.getByRole('button', { name: 'Generate sentence' });
    expect(screen.getByTestId('sentence').parentElement!.contains(generate)).toBe(true); // beside the sentence
    expect(generate.innerHTML).not.toBe(refresh.innerHTML); // its own icon, not Refresh's
    fireEvent.click(generate);
    await waitFor(() => expect(sentence()).not.toBe(shown), { timeout: 10_000 });
  });

  it('keeps the sentence box in the sentence card, every suggestion in the Suggestions card, and the strength panel apart', { timeout: 30_000 }, async () => {
    render(<App />);
    await waitFor(() => expect(cards().length).toBeGreaterThan(0), { timeout: 10_000 });
    const sentenceCard = screen.getByTestId('sentence').closest('.panel')!;
    expect(sentenceCard.className).toBe('panel sentence-card');
    expect(screen.getByRole('region', { name: 'Source text' })).toBe(sentenceCard);
    expect(sentenceCard.contains(screen.getByTestId('sentence'))).toBe(true);
    const suggestions = screen.getByRole('heading', { name: 'Suggestions' }).closest('.panel')!;
    expect(suggestions.className).toBe('panel suggestions');
    expect(suggestions.contains(screen.getByRole('group', { name: 'Order by' }))).toBe(true);
    expect(suggestions.contains(screen.getByRole('button', { name: 'Refresh' }))).toBe(true);
    for (const c of cards()) expect(suggestions.contains(c)).toBe(true);
    const strength = screen.getByRole('heading', { name: 'Bits: for an attacker who knows this tool' }).closest('.panel')!;
    expect(suggestions.contains(strength)).toBe(false);
    expect(sentenceCard.contains(strength)).toBe(false);
  });

  it('puts the site presets and the open paste box in the Presets card under Typing mode, above the Requirement options', () => {
    render(<App />);
    const presets = screen.getByRole('region', { name: 'Presets' });
    const mode = within(presets).getByRole('region', { name: 'Typing mode' });
    const site = within(presets).getByRole('region', { name: 'Site rules' });
    expect(mode.compareDocumentPosition(site) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const form = screen.getByRole('heading', { name: 'Requirement options' }).closest('.panel')!;
    expect(form.contains(presets)).toBe(false);
    expect(presets.nextElementSibling).toBe(form);
    expect(within(presets).getByRole('button', { name: /Typical site/ })).toBeTruthy();
    expect(within(presets).getByRole('textbox', { name: "The site's password rules" })).toBeTruthy(); // no disclosure to open
  });

  it('lets the generated sentence be edited, labelled Custom and built as your own once edited, copied, and replaced by a new draw', { timeout: 30_000 }, async () => {
    render(<App />);
    await waitFor(() => expect(cards().length).toBeGreaterThan(0), { timeout: 10_000 });
    const field = screen.getByLabelText('Sentence') as HTMLTextAreaElement;
    const source = () => screen.getByTestId('sentence-source').textContent;
    expect(source()).toBe('Generated');
    const drawn = field.value;
    const hints = () =>
      cards().map((c) => {
        const why = within(c).queryByRole('button', { name: 'Why?' });
        if (why) fireEvent.click(why); // the hint shows with the card's "Why?"
        return within(c).getByText((_, el) => el?.classList.contains('hint-line') === true).textContent!.replace('Hint: ', '');
      });
    expect(screen.getByRole('button', { name: 'Copy sentence' }).parentElement).toBe(field.parentElement); // beside the sentence, with Generate
    fireEvent.change(field, { target: { value: 'Sally eats sweets on Sundays' } });
    expect(source()).toBe('Custom'); // as soon as it is edited
    expect(screen.getByRole('region', { name: 'Unapplied changes' })).toBeTruthy(); // a draft, like any other edit
    fireEvent.keyDown(field, { key: 'Enter' });
    await waitFor(() => expect(hints().every((h) => /sally/i.test(h))).toBe(true), { timeout: 10_000 });
    expect(screen.queryByRole('heading', { name: 'Bits: for an attacker who knows this tool' })).toBeNull(); // scored as text, not as a draw
    expect(screen.getByRole('heading', { name: 'Bits for your sentence' })).toBeTruthy();
    // Back to the words as drawn, it is the generated sentence again.
    fireEvent.change(field, { target: { value: drawn } });
    expect(source()).toBe('Generated');
    fireEvent.keyDown(field, { key: 'Enter' });
    await waitFor(() => expect(new Set(hints())).toEqual(new Set([drawn])), { timeout: 10_000 });
    fireEvent.change(field, { target: { value: 'Sally eats sweets on Sundays' } });
    fireEvent.click(screen.getByRole('button', { name: 'Generate sentence' })); // a new draw replaces the edit
    await waitFor(() => expect(field.value).not.toMatch(/Sally|^$/), { timeout: 10_000 });
    expect(field.value).not.toBe(drawn);
    expect(source()).toBe('Generated');
    expect(screen.queryByRole('region', { name: 'Unapplied changes' })).toBeNull();
  });

  it('has a Scoring page with the rubric and the bits explanation, and keeps the typing test and list in the right column', async () => {
    render(<App />);
    expect(screen.getByLabelText('Typing test')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'My list' })).toBeTruthy();
    expect(screen.queryByText('How difficulty is scored')).toBeNull();
    window.location.hash = '#/scoring';
    fireEvent(window, new Event('hashchange'));
    expect(await screen.findByRole('heading', { name: 'Strength, Raw and bits' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Difficulty, 0 to 100' })).toBeTruthy();
    expect(screen.getByText('Finger rolls')).toBeTruthy();
    // Deliberate swaps come with their words: no memory load, no memorability penalty.
    expect(screen.getByText(/adds nothing to memory load and costs no memorability/)).toBeTruthy();
    expect(screen.getByText(/a deliberate swap costs nothing/)).toBeTruthy();
    // Strength's tip names its band, never a preset: the presets are targets for the bits.
    expect(screen.getByText(/its tip says high, fair or low/)).toBeTruthy();
    expect(screen.queryByText(/green from the Strong preset/)).toBeNull();
    expect(screen.getByRole('link', { name: 'Scoring' }).getAttribute('aria-current')).toBe('page');
    expect(screen.getByText(/read like a sentence/)).toBeTruthy(); // the one app description, on every page
    // The options each mode fills in, one column per mode, and what they measure.
    expect(screen.getByRole('heading', { name: 'Options by mode' })).toBeTruthy();
    const options = screen.getByRole('table', { name: 'Options by mode' });
    expect(within(options).getAllByRole('columnheader').map((h) => h.textContent)).toEqual(['Option', 'Two-finger', 'Ten-finger', 'One-handed', 'Minimal-quick']);
    const rows = within(options).getAllByRole('row').slice(1);
    expect(rows.map((r) => r.firstElementChild!.textContent)).toEqual([
      'Strength target', 'Shortest that meets the target', 'Typing comfort', 'Avoid pinky stretches', 'Keep Shift within reach', 'Ease awkward words with deliberate swaps',
      'Separator', 'Include a number', 'Minimum swaps', 'Capital initials', 'Two-letter words', 'Made-up nouns', 'Glue',
    ]);
    expect(within(rows[0]!).getAllByRole('cell').map((c) => c.textContent)).toEqual(['Strength target', '40 bits (Everyday)', '40 bits (Everyday)', '40 bits (Everyday)', '4 bits (Minimal)']);
    expect(within(rows[3]!).getAllByRole('cell')[1]!.textContent).toBe('— 1'); // two-finger: not used, footnote 1
    expect(screen.getByText('Two index fingers have no pinky to stretch.').tagName).toBe('LI');
    expect(screen.getByRole('heading', { name: 'Measured' })).toBeTruthy();
    const measured = screen.getByRole('table', { name: 'Measured by mode' });
    expect(within(measured).getAllByRole('row').slice(1).map((r) => r.firstElementChild!.textContent)).toEqual(['Two-finger', 'Ten-finger', 'One-handed', 'Minimal-quick']);
    expect(screen.getByText(/600 suggestions per mode/)).toBeTruthy();
  });

  it('has one main landmark and one level-1 heading, the title, on each page: the page showing is the main one, and the Passwords page behind is hidden', { timeout: 30_000 }, async () => {
    render(<App />);
    const TITLE = '7he Eleg@nt Pa$$word!';
    const landmarks = () => ({
      main: screen.getAllByRole('main').map((m) => m.className.split(' ')[0]),
      notHidden: [...document.querySelectorAll('main:not([hidden])')].map((m) => m.className.split(' ')[0]),
      titles: screen.getAllByRole('heading', { level: 1 }).map((h) => h.textContent),
    });
    expect(landmarks()).toEqual({ main: ['columns'], notHidden: ['columns'], titles: [TITLE] });
    for (const [hash, heading, page] of [['#/scoring', 'Strength, Raw and bits', 'scoring'], ['#/fun', 'Rebuild this app from two prompts', 'fun']] as const) {
      window.location.hash = hash;
      fireEvent(window, new Event('hashchange'));
      const shown = await screen.findByRole('heading', { name: heading }, { timeout: 10_000 }); // the page's code is loaded when it is first asked for
      expect(landmarks(), page).toEqual({ main: [page], notHidden: [page], titles: [TITLE] });
      expect(shown.closest('main')!.className, 'the page is inside its landmark').toBe(page);
      expect(document.querySelectorAll('main').length, 'the Passwords page stays mounted behind').toBe(2);
    }
    window.location.hash = '';
    fireEvent(window, new Event('hashchange'));
    expect(landmarks()).toEqual({ main: ['columns'], notHidden: ['columns'], titles: [TITLE] });
  });

  it('shows the title above the tabs with the description beside it and the SalientForm credit', () => {
    render(<App />);
    const title = screen.getByRole('heading', { level: 1 });
    expect(title.textContent).toBe('7he Eleg@nt Pa$$word!');
    const nav = screen.getByRole('navigation', { name: 'Pages' });
    expect(title.compareDocumentPosition(nav) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy(); // title first, tabs after
    const credit = screen.getByText((_, el) => el?.classList.contains('brand') === true);
    expect(credit.textContent?.replace(/\s+/g, ' ').trim()).toBe('brought to you by SalientForm');
    expect(credit.querySelector('strong')?.textContent).toBe('SalientForm'); // only the name is bold
    const license = screen.getByRole('link', { name: 'MIT License' });
    expect(license.getAttribute('href')).toBe('https://github.com/SalientForm/elegant-password/blob/main/LICENSE');
    expect(credit.compareDocumentPosition(license) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy(); // beneath the credit
    expect(screen.getByText(/read like a sentence/)).toBeTruthy();
  });
});

describe('App in the medium range', () => {
  const mediumScreen = () =>
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      value: (query: string) => ({ matches: query === MEDIUM, media: query, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false }),
    });
  afterEach(() => {
    delete (window as unknown as { matchMedia?: unknown }).matchMedia;
  });
  const strips = () => screen.queryAllByRole('button', { expanded: false }).filter((b) => b.className === 'strip-button');
  const shown = (id: string) => !document.getElementById(`section-panel-${id}`)!.hidden;

  it('shows two columns, Options and Suggestions at first with Testing shrunk to a button; the outer columns trade places, Suggestions stays', { timeout: 30_000 }, async () => {
    mediumScreen();
    render(<App />);
    await waitFor(() => expect(cards().length).toBeGreaterThan(0), { timeout: 10_000 });
    const main = document.querySelector('main')!;
    expect(main.className).toBe('columns medium outer-options');
    expect(strips().map((b) => `${b.textContent} (${b.parentElement!.className})`)).toEqual(['Testing (strip right)']);
    expect([shown('options'), shown('suggestions'), shown('list')]).toEqual([true, true, false]);
    expect(screen.getByText('Requirement options')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Testing' }));
    expect(main.className).toBe('columns medium outer-list');
    expect(strips().map((b) => `${b.textContent} (${b.parentElement!.className})`)).toEqual(['Options (strip left)']);
    expect([shown('options'), shown('suggestions'), shown('list')]).toEqual([false, true, true]);
    expect(document.activeElement).toBe(document.getElementById('section-panel-list')); // focus follows the opened column
    expect(cards().length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole('button', { name: 'Options' }));
    expect(main.className).toBe('columns medium outer-options');
    expect([shown('options'), shown('suggestions'), shown('list')]).toEqual([true, true, false]);
  });
});

describe('App in the medium range: Show from the bar', () => {
  beforeEach(() => {
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      value: (query: string) => ({ matches: query === MEDIUM, media: query, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false }),
    });
  });
  afterEach(() => {
    delete (window as unknown as { matchMedia?: unknown }).matchMedia;
  });

  it('leaves focus in the field Show put it in while that field is typed in, when the options were open already', { timeout: 30_000 }, async () => {
    render(<App />);
    await waitFor(() => expect(cards().length).toBeGreaterThan(0), { timeout: 10_000 });
    await typeAfterShow();
  });

  it('opens the options from Testing and puts focus in the field at fault, where typing keeps it', { timeout: 30_000 }, async () => {
    render(<App />);
    await waitFor(() => expect(cards().length).toBeGreaterThan(0), { timeout: 10_000 });
    fireEvent.click(screen.getByRole('button', { name: 'Testing' }));
    expect(document.getElementById('section-panel-options')!.hidden).toBe(true);
    await typeAfterShow();
    expect(document.getElementById('section-panel-options')!.hidden).toBe(false);
  });
});

describe('App when too narrow for three columns', () => {
  const narrowScreen = () =>
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      value: (query: string) => ({ matches: query === NARROW || query === MEDIUM, media: query, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false }),
    });
  afterEach(() => {
    delete (window as unknown as { matchMedia?: unknown }).matchMedia;
  });
  const strips = () => screen.queryAllByRole('button', { expanded: false }).filter((b) => b.className === 'strip-button');
  const stripLabels = () => strips().map((b) => b.textContent);
  const visibleHeadings = () => screen.getAllByRole('heading').map((h) => h.textContent); // hidden columns are out of the accessibility tree

  it('keeps one column open and shrinks the other two to Options, Suggestions and Testing buttons, in column order', { timeout: 30_000 }, async () => {
    narrowScreen();
    render(<App />);
    await waitFor(() => expect(cards().length).toBeGreaterThan(0), { timeout: 10_000 });
    expect(stripLabels()).toEqual(['Options', 'Testing']); // Suggestions is open at first
    expect(document.getElementById('section-panel-options')!.hidden).toBe(true);
    expect(document.getElementById('section-panel-list')!.hidden).toBe(true);
    expect(screen.queryByRole('textbox', { name: 'Typing test' })).toBeNull(); // hidden columns are out of the accessibility tree
    const main = document.querySelector('main')!;
    expect(main.className).toBe('columns narrow focus-suggestions');
    // The strips keep their columns' places; the shrunken columns stay in the DOM, hidden. A strip left of the
    // open column reads bottom to top ("left"), one right of it top to bottom ("right").
    expect([...main.children].slice(0, 5).map((c) => `${c.className}${(c as HTMLElement).hidden ? ' (hidden)' : ''}`)).toEqual(['strip left', 'sidebar (hidden)', 'results', 'strip right', 'aside (hidden)']);
    for (const b of strips()) expect(b.getAttribute('aria-controls')).toBe(`section-panel-${b.textContent === 'Options' ? 'options' : 'list'}`);

    fireEvent.click(screen.getByRole('button', { name: 'Options' }));
    expect(stripLabels()).toEqual(['Suggestions', 'Testing']);
    expect(main.className).toBe('columns narrow focus-options');
    expect(strips().map((b) => b.parentElement!.className)).toEqual(['strip right', 'strip right']); // both right of the open column
    expect(document.activeElement).toBe(document.getElementById('section-panel-options')); // focus follows the opened column
    expect(screen.getByText('Requirement options')).toBeTruthy();
    expect(screen.getByText('Swaps')).toBeTruthy();
    expect(screen.queryAllByRole('article')).toHaveLength(0);
    fireEvent.click(screen.getByRole('button', { name: 'Strict' }));
    expect(screen.getByRole('region', { name: 'Unapplied changes' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Testing' }));
    expect(stripLabels()).toEqual(['Options', 'Suggestions']);
    expect(strips().map((b) => b.parentElement!.className)).toEqual(['strip left', 'strip left']); // both left of it
    expect(screen.getByRole('textbox', { name: 'Typing test' })).toBeTruthy();
    expect(visibleHeadings()).toContain('My list');
    expect(visibleHeadings()).not.toContain('Suggestions');
    expect(screen.getByRole('region', { name: 'Unapplied changes' })).toBeTruthy(); // the floating buttons follow

    fireEvent.click(screen.getByRole('button', { name: 'Suggestions' }));
    expect(stripLabels()).toEqual(['Options', 'Testing']);
    expect(screen.getByLabelText('Sentence')).toBeTruthy();
    expect(cards().length).toBeGreaterThan(0);
  });

  it('leaves focus in the field Show put it in while that field is typed in, when the options were the open column', { timeout: 30_000 }, async () => {
    narrowScreen();
    render(<App />);
    await waitFor(() => expect(cards().length).toBeGreaterThan(0), { timeout: 10_000 });
    fireEvent.click(screen.getByRole('button', { name: 'Options' }));
    await typeAfterShow();
  });

  it('keeps a shrunken column mounted, so what was open in it is still open when it comes back', { timeout: 30_000 }, async () => {
    narrowScreen();
    render(<App />);
    await waitFor(() => expect(cards().length).toBeGreaterThan(0), { timeout: 10_000 });
    fireEvent.click(within(cards()[0]!).getByRole('button', { name: 'Why?' }));
    expect(within(cards()[0]!).getByRole('button', { name: 'Hide why' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Testing' }));
    expect(document.getElementById('section-panel-suggestions')!.hidden).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Suggestions' }));
    expect(document.getElementById('section-panel-suggestions')!.hidden).toBe(false);
    expect(within(cards()[0]!).getByRole('button', { name: 'Hide why' })).toBeTruthy();
  });
});

describe('App on a phone', () => {
  const phoneScreen = () =>
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      value: (query: string) => ({ matches: query === NARROW || query === MEDIUM || query === PHONE, media: query, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false }),
    });
  afterEach(() => {
    delete (window as unknown as { matchMedia?: unknown }).matchMedia;
  });

  it('gives the open column the whole width under a bar: the page links behind a hamburger at the left, the column tabs centred', { timeout: 30_000 }, async () => {
    phoneScreen();
    render(<App />);
    await waitFor(() => expect(cards().length).toBeGreaterThan(0), { timeout: 10_000 });
    const main = document.querySelector('main')!;
    expect(main.className).toBe('columns narrow phone focus-suggestions');
    expect(main.querySelector('.strip')).toBeNull(); // the tabs in the bar do the strips' job
    expect(document.querySelector('.phone-bar > :first-child')!.className).toBe('phone-menu'); // the menu comes first, at the left
    const tabs = within(screen.getByRole('tablist', { name: 'Sections' })).getAllByRole('tab');
    expect(tabs.map((tab) => tab.textContent)).toEqual(['Options', 'Suggestions', 'Testing']);
    expect(tabs[1]!.getAttribute('aria-selected')).toBe('true');
    expect(screen.queryByRole('navigation', { name: 'Pages' })).toBeNull(); // the page links are folded away
    expect(document.getElementById('section-panel-options')!.hidden).toBe(true);

    fireEvent.click(screen.getByRole('tab', { name: 'Options' }));
    expect(main.className).toBe('columns narrow phone focus-options');
    expect(screen.getByRole('tabpanel', { name: 'Options' })).toBe(document.getElementById('section-panel-options')); // the tab controls the column
    expect(screen.getByText('Requirement options')).toBeTruthy();
    expect(screen.queryAllByRole('article')).toHaveLength(0);
    fireEvent.click(screen.getByRole('tab', { name: 'Testing' }));
    expect(screen.getByRole('textbox', { name: 'Typing test' })).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'Suggestions' }));
    expect(cards().length).toBeGreaterThan(0);

    const menu = screen.getByRole('button', { name: 'Pages' });
    expect(menu.getAttribute('aria-expanded')).toBe('false');
    expect(menu.getAttribute('aria-controls')).toBe('phone-pages');
    expect(document.getElementById('phone-pages')!.hidden).toBe(true); // the menu it controls exists, hidden, while closed
    fireEvent.click(menu);
    expect(document.getElementById('phone-pages')!.hidden).toBe(false);
    expect(menu.getAttribute('aria-expanded')).toBe('true');
    const links = within(screen.getByRole('navigation', { name: 'Pages' })).getAllByRole('link');
    expect(links.map((a) => a.textContent)).toEqual(['Passwords', 'Scoring', 'Fun']);
    expect(links[0]!.getAttribute('aria-current')).toBe('page');
    within(screen.getByRole('navigation', { name: 'Pages' })).getByRole('link', { name: 'Scoring' }).focus();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('navigation', { name: 'Pages' })).toBeNull(); // Escape closes the menu
    expect(document.activeElement).toBe(menu); // and focus returns to the hamburger rather than dropping to the body
    fireEvent.click(menu);
    window.location.hash = '#/scoring';
    fireEvent(window, new Event('hashchange'));
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Difficulty, 0 to 100' })).toBeTruthy());
    expect(screen.queryByRole('navigation', { name: 'Pages' })).toBeNull(); // choosing a page closes it
    expect(screen.queryByRole('tablist', { name: 'Sections' })).toBeNull(); // no columns here: the page's name stands in
    expect(document.querySelector('.phone-page')!.textContent).toBe('Scoring');
    window.location.hash = '';
  });
});

describe('App: Enter inside forms and number fields', () => {
  it('lets Enter in the add-mapping form add the mapping even while changes are pending, instead of submitting the draft', { timeout: 30_000 }, async () => {
    render(<App />);
    await waitFor(() => expect(cards().length).toBeGreaterThan(0), { timeout: 10_000 });
    fireEvent.click(screen.getByRole('button', { name: 'Strict' })); // a pending draft
    expect(screen.getByRole('region', { name: 'Unapplied changes' })).toBeTruthy();
    const replace = screen.getByLabelText('Replace') as HTMLInputElement;
    const withField = screen.getByLabelText('With') as HTMLInputElement;
    fireEvent.change(replace, { target: { value: 'cat' } });
    fireEvent.change(withField, { target: { value: 'k@' } });
    expect(fireEvent.keyDown(withField, { key: 'Enter' })).toBe(true); // not prevented: the form's own submission goes ahead
    expect(screen.getByRole('region', { name: 'Unapplied changes' })).toBeTruthy(); // and the draft was not submitted by it
    fireEvent.submit(withField.closest('form')!);
    expect(screen.getByRole('button', { name: /Remove cat to k@/ })).toBeTruthy();
  });

  it('applies the clamped number a field shows when Enter is pressed in it, not an earlier valid prefix', { timeout: 30_000 }, async () => {
    render(<App />);
    await waitFor(() => expect(cards().length).toBeGreaterThan(0), { timeout: 10_000 });
    const count = screen.getByLabelText('Suggestions') as HTMLInputElement;
    fireEvent.focus(count);
    fireEvent.change(count, { target: { value: '3' } }); // "3" on the way to "30": committed as a draft
    fireEvent.change(count, { target: { value: '30' } }); // over the maximum of 20: not committed
    fireEvent.keyDown(count, { key: 'Enter' });
    await waitFor(() => expect(saved().req.count).toBe(20));
    expect(count.value).toBe('20');
  });
});

describe('App: a stored session the page could not draw', () => {
  const passwordsShown = () => cards().map((c) => within(c).getByText((_, el) => el?.classList.contains('password') === true).textContent!);
  const SESSION = 'elegant-passwords:session:v1';
  type Stored = { outcome: { suggestions: { difficulty: Record<string, unknown>; hint: string }[]; plan: Record<string, unknown> } };

  it.each<[string, (record: Stored) => void]>([
    ['a plan figure that is text', (r) => void (r.outcome.plan.lengthPenaltyBits = '9')],
    ['measurements another typing mode cannot score the cards from', (r) => r.outcome.suggestions.forEach((s) => void (s.difficulty = { ...s.difficulty, mode: 'two-finger', measurements: {} }))],
    ['a batch with no passwords in it', (r) => void (r.outcome.suggestions = [])],
    ['a hint far longer than any the app makes', (r) => void (r.outcome.suggestions[0]!.hint = 'x'.repeat(3000))],
  ])('is dropped on load and drawn afresh, never the error page: %s', { timeout: 30_000 }, async (_, tamper) => {
    const first = render(<App />);
    await waitFor(() => expect(cards().length).toBeGreaterThan(0), { timeout: 10_000 });
    const before = passwordsShown();
    await waitFor(() => expect(JSON.parse(window.sessionStorage.getItem(SESSION)!).outcome).toBeTruthy());
    first.unmount();
    const record = JSON.parse(window.sessionStorage.getItem(SESSION)!) as Stored;
    tamper(record);
    window.sessionStorage.setItem(SESSION, JSON.stringify(record));

    render(<App />);
    expect(screen.queryAllByRole('article')).toHaveLength(0); // nothing of the record is shown
    await waitFor(() => expect(cards().length).toBeGreaterThan(0), { timeout: 10_000 });
    expect(passwordsShown().filter((p) => before.includes(p))).toEqual([]);
    for (const why of screen.getAllByRole('button', { name: 'Why?' })) fireEvent.click(why);
    expect(screen.queryByText('Something went wrong')).toBeNull();
    expect(screen.getAllByText(/^Difficulty score: \d+ \/ 100/).length).toBe(cards().length);
  });
});

describe('App header', () => {
  it('is one header holding the title area and the page tabs on desktop; on a phone the sticky bar sits outside it', { timeout: 30_000 }, async () => {
    const { unmount } = render(<App />);
    const header = screen.getByRole('banner');
    expect(header.className).toBe('app-header');
    expect(within(header).getByRole('heading', { level: 1 }).textContent).toBe('7he Eleg@nt Pa$$word!');
    expect(within(header).getByRole('navigation', { name: 'Pages' })).toBeTruthy();
    unmount();
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      value: (query: string) => ({ matches: query === NARROW || query === MEDIUM || query === PHONE, media: query, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false }),
    });
    try {
      render(<App />);
      const phoneHeader = screen.getByRole('banner');
      expect(within(phoneHeader).getByRole('heading', { level: 1 })).toBeTruthy();
      expect(phoneHeader.querySelector('.phone-bar')).toBeNull(); // the bar must stick on its own, so it is not inside the header
      expect(document.querySelector('.phone-bar')).toBeTruthy();
    } finally {
      delete (window as unknown as { matchMedia?: unknown }).matchMedia;
    }
  });
});
