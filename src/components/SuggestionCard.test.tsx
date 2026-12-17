// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { fromSentence } from '../lib/fromSentence';
import { defaultRequirements, type Requirements, type Suggestion } from '../lib/generate';
import { generate } from '../lib/engine';
import { seeded } from '../lib/testRandom';
import { needsStack, SuggestionCard, type CardContext } from './SuggestionCard';

afterEach(cleanup);

const first = (over: Partial<Requirements>, seed = 1) => {
  const r = generate({ ...defaultRequirements(), count: 1, ...over }, { rng: seeded(seed) });
  return { s: r.suggestions[0]!, context: { source: 'drawn' as const, targetBits: 0 } };
};
const show = (s: Suggestion, context: CardContext, index = 0, extra: Partial<React.ComponentProps<typeof SuggestionCard>> = {}) =>
  render(<SuggestionCard suggestion={s} context={context} index={index} {...extra} />);

describe('SuggestionCard', () => {
  it('explains the opening capital, same-row moves and the separator, and lists every check', async () => {
    const { s, context } = first({ separator: ';' });
    show(s, context);
    expect(screen.queryByText('Fast to type')).toBeNull(); // closed until asked
    fireEvent.click(screen.getByRole('button', { name: 'Why?' }));
    const why = screen.getByText('Fast to type').closest('section')!;
    expect(within(why).getByText(/the opening capital/)).toBeTruthy();
    expect(within(why).getByText(/same keyboard row/)).toBeTruthy();
    expect(within(why).getByText(/joined with ";"/)).toBeTruthy();
    expect(screen.getByText((_, el) => el?.classList.contains('hint-line') === true).textContent).toBe(`Hint: ${s.hint}`);
    for (const c of s.checks) expect(screen.getByText(c.rule)).toBeTruthy();
    // The memorability breakdown is in the "Why?" block and agrees with the badge.
    expect(screen.getByRole('heading', { name: `Memorability: ${s.memorability} / 100` })).toBeTruthy();
    expect(screen.getByText(/hint words keep their full length/)).toBeTruthy();
    expect(screen.getByText(/brevity \d+%/)).toBeTruthy();
    expect(screen.getByText(/^(No random swaps, so no penalty\.|\d+ words? ha(s|ve) random swaps: −\d+ points\.)( The (\d+ )?deliberate swaps? costs? nothing: (it|each) comes with its word\.)?$/)).toBeTruthy();
  });

  it('marks the bits figure when the password is below the strength target, and only then', () => {
    const { s, context } = first({});
    show(s, { ...context, targetBits: Math.ceil(s.bits) + 1 });
    expect(screen.getByText(new RegExp(`bits if the tool is known, below the ${Math.ceil(s.bits) + 1}-bit target`)).classList.contains('below')).toBe(true);
    cleanup();
    show(s, { ...context, targetBits: Math.floor(s.bits) });
    expect(screen.getByText(/bits if the tool is known$/).classList.contains('below')).toBe(false);
  });

  it('explains whole-word capitals, initials, spaces, no separator and a chosen stretch', () => {
    const open = () => fireEvent.click(screen.getByRole('button', { name: 'Why?' }));
    const caps = first({ minUppercase: 3, separator: ' ' });
    show(caps.s, caps.context);
    open();
    expect(screen.getByText(/held once for the word in capitals/)).toBeTruthy();
    expect(screen.getByText(/Spaces between words go to your thumb/)).toBeTruthy();
    cleanup();
    const initials = first({ initials: 2, separator: '', twists: 0 }, 21);
    show(initials.s, initials.context);
    open();
    expect(screen.getByText(/2 capital initials/)).toBeTruthy();
    expect(screen.getByText(/became “[A-Z]” \(1 of \d+ letters\)/)).toBeTruthy(); // initials explained in the memorability section
    expect(screen.getByText(/Capital letters stand for whole words/)).toBeTruthy();
    expect(screen.getByText(/run together with no separator/)).toBeTruthy();
    cleanup();
    const dash = first({ separator: '-' });
    show(dash.s, dash.context);
    open();
    expect(screen.getByText(/pinky stretch, kept because you chose it/)).toBeTruthy();
  });

  it('shows the user\'s own sentence with its change steps and the random bits', async () => {
    const r = fromSentence('jupiter brings 5 leds for piece', { ...defaultRequirements(), separator: ';', glue: true, initials: 1, twists: 1, minLength: 8, count: 1 }, undefined, { rng: seeded(12) });
    const s = r.suggestions[0]!;
    show(s, { source: 'own', targetBits: 0 });
    fireEvent.click(screen.getByRole('button', { name: 'Why?' }));
    expect(screen.getByText(/It is your own sentence/)).toBeTruthy();
    expect(screen.queryByText(/your word/)).toBeNull(); // chips carry no "your word" label
    for (const step of s.steps) expect(screen.getByText(step)).toBeTruthy();
    const initial = s.words.find((w) => /^[A-Z]$/.test(w.text) && w.original !== w.text)!;
    expect(initial).toBeDefined(); // the one random initial asked for
    expect(screen.getByText(new RegExp(`Capital letters stand for whole words: picture “${initial.original}” for ${initial.text}`))).toBeTruthy(); // explained for the user's own sentence too
    fireEvent.mouseEnter(screen.getByText(`Strength ${Math.round(s.strength)}`).parentElement!);
    expect(screen.getByRole('tooltip').textContent).toMatch(/^Strength \d+ bits, .*; from the password alone$/); // the same wording as any password
    fireEvent.mouseLeave(screen.getByText(`Strength ${Math.round(s.strength)}`).parentElement!);
    await waitFor(() => expect(screen.queryByRole('tooltip')).toBeNull());
    expect(screen.queryByText(/random bits/)).toBeNull();
    fireEvent.mouseEnter(screen.getByText(`Difficulty ${s.difficulty.score}`).parentElement!);
    expect(screen.getByRole('tooltip').textContent).toBe(`Difficulty ${s.difficulty.score}, ${s.difficulty.label.toLowerCase()} (ten-finger)`);
    fireEvent.mouseLeave(screen.getByText(`Difficulty ${s.difficulty.score}`).parentElement!);
    await waitFor(() => expect(screen.queryByRole('tooltip')).toBeNull());
    expect(screen.getByText(`Memorability ${s.memorability}`)).toBeTruthy();
    fireEvent.mouseEnter(screen.getByText(`Strength ${Math.round(s.strength)}`).parentElement!);
    expect(screen.getByRole('tooltip').textContent).toMatch(/^Strength \d+ bits, (high|fair|low): for an attacker who knows English and the usual habits but not this tool; from the password alone$/);
  });

  it('toggles "Why?", marks unmet checks, and adds to the list', () => {
    const { s, context } = first({});
    const onAdd = vi.fn();
    const broken: Suggestion = { ...s, checks: [...s.checks, { rule: 'Made-up rule', met: false, how: 'never' }] };
    show(broken, context, 1, { onAdd });
    expect(screen.queryByText('Fast to type')).toBeNull(); // closed by default
    fireEvent.click(screen.getByRole('button', { name: 'Why?' }));
    expect(screen.getByText('Fast to type')).toBeTruthy();
    expect(screen.getByText('Made-up rule').closest('li')!.className).toBe('unmet');
    fireEvent.click(screen.getByRole('button', { name: 'Hide why' }));
    expect(screen.queryByText('Fast to type')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    expect(onAdd).toHaveBeenCalledWith(broken);
    cleanup();
    show(s, context, 0, { onAdd, selected: true });
    expect((screen.getByRole('button', { name: 'Added' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('lists deliberate swaps apart from random swaps, as a fixed rule that adds no bits and nothing to remember', () => {
    const { s, context } = first({});
    const hint = '13 wise kids openly pet twisty toys';
    const password = '13;Wyse;kyd$;openly;pet;twysty;toys';
    const swapped: Suggestion = {
      ...s,
      password,
      hint,
      twists: [{ wordIndex: 2, mapping: { from: 's', to: '$', kind: 'symbol' }, before: 'kyds', after: 'kyd$' }],
    };
    show(swapped, context);
    fireEvent.click(screen.getByRole('button', { name: 'Why?' }));
    expect(screen.getByText(/Deliberate swaps make awkward words easier to type\. They follow a fixed rule, so they add no\s+strength and nothing to remember/)).toBeTruthy();
    const deliberate = document.querySelector('.eased-list')!;
    expect([...deliberate.querySelectorAll('li')].map((li) => li.textContent)).toEqual([
      'i → y in “wise” (wyse) removes the long reach w-i (deliberate swap)',
      'i → y in “kids” (kyds) removes the same-finger jump k-i (deliberate swap)',
      'i → y in “twisty” (twysty) removes the long reach w-i (deliberate swap)',
    ]);
    // The random swap is listed on its own, on the word as typed.
    const random = [...document.querySelectorAll('.twist-list:not(.eased-list) li')].map((li) => li.textContent);
    expect(random).toContain('s → $ in “kyds” (symbol swap)');
    // Memorability charges the random swap only, and the swapped words keep their full length.
    expect(screen.getByText(/^7 of 7 hint words keep their full length\./)).toBeTruthy();
    expect(screen.getByText('1 word has random swaps: −5 points. The 3 deliberate swaps cost nothing: each comes with its word.')).toBeTruthy();
  });
});

describe('SuggestionCard rows', () => {
  // jsdom has no layout: content widths come from a faked Range, box widths from faked getters. The browser's own
  // getters are restored afterwards (offsetWidth lives on HTMLElement.prototype itself, so it must be put back, not deleted).
  const original = {
    offsetWidth: Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetWidth'),
    range: Object.getOwnPropertyDescriptor(Range.prototype, 'getBoundingClientRect'),
  };
  const widths = { text: 0, buttons: 0, row: 0, box: 0 };
  let constructed = 0;
  /** The elements the shared observer is watching: told to observe and not yet to stop. */
  const watched = new Set<Element>();
  let notify: ((entries: { target: Element }[]) => void) | undefined;
  beforeAll(() => {
    Object.defineProperty(Range.prototype, 'getBoundingClientRect', {
      configurable: true,
      value(this: Range) {
        const el = this.startContainer as HTMLElement;
        return { width: el.classList?.contains('password') ? widths.text : widths.buttons };
      },
    });
    Object.defineProperty(HTMLElement.prototype, 'offsetWidth', { configurable: true, get: () => widths.box });
    Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => widths.row });
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(cb: (entries: { target: Element }[]) => void) {
          constructed++;
          notify = cb;
        }
        observe(el: Element) {
          watched.add(el);
        }
        unobserve(el: Element) {
          watched.delete(el);
        }
        disconnect() {}
      },
    );
  });
  afterAll(() => {
    vi.unstubAllGlobals();
    if (original.offsetWidth) Object.defineProperty(HTMLElement.prototype, 'offsetWidth', original.offsetWidth);
    delete (HTMLElement.prototype as { clientWidth?: unknown }).clientWidth; // the fake shadowed Element.prototype's
    if (original.range) Object.defineProperty(Range.prototype, 'getBoundingClientRect', original.range);
    else delete (Range.prototype as { getBoundingClientRect?: unknown }).getBoundingClientRect;
  });
  const set = (next: Partial<typeof widths>) => Object.assign(widths, next);
  const head = () => document.querySelector<HTMLElement>('.card-head')!;
  const resize = () => act(() => notify?.([{ target: head() }]));

  it('stacks the password, the badges and the buttons into centred rows only when the password at full width and the buttons cannot share one', () => {
    const { s, context } = first({});
    set({ text: 220, buttons: 120, row: 400, box: 120 }); // 220 + 120 fits in 400
    const { unmount } = show(s, context);
    expect(head().className).toBe('card-head');
    unmount();
    set({ text: 300 }); // 300 + 120 does not
    show(s, context);
    expect(head().className).toBe('card-head stacked');
    expect(needsStack(head())).toBe(true);
  });

  it('un-stacks as soon as there is room again, measuring content rather than the boxes the stacked layout changes', () => {
    const { s, context } = first({});
    set({ text: 300, buttons: 120, row: 400, box: 400 });
    show(s, context);
    expect(head().className).toBe('card-head stacked');
    set({ row: 600, box: 600 }); // wider now; the buttons' box reads as the whole row, their content does not
    resize();
    expect(head().className).toBe('card-head');
  });

  it('keeps its last answer while its column is hidden and measures again once shown, including a card that mounted hidden', () => {
    const { s, context } = first({});
    set({ text: 300, buttons: 120, row: 0, box: 0 }); // no layout at all: mounted in a hidden column
    show(s, context);
    expect(head().className).toBe('card-head');
    expect(needsStack(head())).toBeUndefined();
    set({ row: 400 }); // shown
    resize();
    expect(head().className).toBe('card-head stacked');
    set({ row: 0 }); // hidden again: nothing changes
    resize();
    expect(head().className).toBe('card-head stacked');
    set({ row: 600 });
    resize();
    expect(head().className).toBe('card-head');
  });

  it('shares one ResizeObserver among all cards and stops watching cards that unmount', () => {
    const { s, context } = first({});
    set({ text: 100, buttons: 100, row: 400, box: 100 });
    const before = constructed;
    const mounted = [show(s, context, 0), show(s, context, 1), show(s, context, 2)];
    expect(constructed - before).toBeLessThanOrEqual(1); // at most one more, and only if none existed yet
    expect(watched.size).toBe(6); // each card watches its head (to stack) and its password (to know when it is cut)
    mounted[0]!.unmount();
    expect(watched.size).toBe(4);
    cleanup();
    expect(watched.size).toBe(0);
  });
});

describe('after the rows tests', () => {
  it("leaves the browser's own width getters in place", () => {
    expect(Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetWidth')?.get).toBeTypeOf('function');
    expect(document.createElement('div').offsetWidth).toBe(0); // jsdom's own answer, not undefined
    expect(Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'clientWidth')).toBeUndefined(); // Element.prototype's again
    expect(document.createElement('div').clientWidth).toBe(0);
  });
});

describe('tab stops on a card', () => {
  it('makes a password that fits no stop at all, and the badges and bits figure one stop', async () => {
    const { s, context } = first({});
    show(s, context);
    const password = screen.getByText(s.password);
    expect(password.getAttribute('tabindex')).toBeNull(); // it fits, so it is plain text, not a stop
    expect(password.parentElement!.className).toBe('card-row'); // no tip anchor around it
    expect(screen.queryByRole('button', { name: 'Copy' })).toBeNull(); // copying is the selection's job where the pointer is fine
    const group = screen.getByRole('group', { name: 'Scores' });
    await waitFor(() => expect(group.querySelector('.badge.zxcvbn:not(.pending)')).not.toBeNull(), { timeout: 5000 }); // the zxcvbn badge joins the row once worked out
    const anchors = [...group.querySelectorAll<HTMLElement>('.pw-tip-anchor')];
    expect(anchors.map((a) => a.textContent!.split(' ')[0])).toEqual(['Strength', 'Raw', 'Difficulty', 'zxcvbn', 'Memorability', s.bits.toFixed(1)]);
    expect(anchors.map((a) => a.getAttribute('tabindex'))).toEqual(['0', '-1', '-1', '-1', '-1', '-1']);
    anchors[0]!.focus();
    fireEvent.keyDown(anchors[0]!, { key: 'End' });
    expect(document.activeElement).toBe(anchors[5]); // the bits figure is in the same row
    expect(screen.getByRole('tooltip').textContent).toMatch(/bits for an attacker who knows this tool/);
    expect(anchors.map((a) => a.getAttribute('tabindex'))).toEqual(['-1', '-1', '-1', '-1', '-1', '0']);
  });
});

describe("SuggestionCard: zxcvbn's word", () => {
  it('shows it as the fourth badge, in four words', async () => {
    const { s, context } = first({ separator: ';' });
    const { container } = show(s, context);
    const badge = container.querySelector('.badge.zxcvbn')!;
    expect(badge.textContent).toBe('zxcvbn…'); // while zxcvbn loads
    await waitFor(() => expect(container.querySelector('.badge.zxcvbn')!.textContent).toMatch(/^zxcvbn (very weak|weak|good|strong)$/), { timeout: 5000 });
    const order = [...container.querySelectorAll('.card-head .badge')].map((b) => b.textContent!.split(' ')[0]);
    expect(order).toEqual(['Strength', 'Raw', 'Difficulty', 'zxcvbn', 'Memorability']);
  });
});

