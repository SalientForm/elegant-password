// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { useState } from 'react';
import { DEFAULT_REQUIREMENTS, type Requirements } from '../lib/generate';
import { DEFAULT_MAPPING_SETTINGS, type MappingSettings } from '../lib/mappingSettings';
import { BUILT_IN_MAPPINGS } from '../lib/twists';
import { MADE_UP_NOUNS } from '../lib/grammar';
import { easedText } from '../lib/ease';
import { relevantTo, swapWords, TwistsPanel } from './TwistsPanel';

afterEach(cleanup);

function Harness({ req: initialReq = DEFAULT_REQUIREMENTS, relevant }: { req?: Requirements; relevant?: (m: { from: string }) => boolean }) {
  const [req, setReq] = useState(initialReq);
  const [settings, setSettings] = useState<MappingSettings>(DEFAULT_MAPPING_SETTINGS);
  return (
    <>
      <TwistsPanel req={req} onReqChange={setReq} settings={settings} onSettingsChange={setSettings} relevant={relevant} />
      <output data-testid="state">{JSON.stringify({ twists: req.twists, disabled: settings.disabled, custom: settings.custom })}</output>
    </>
  );
}
const state = () => JSON.parse(screen.getByTestId('state').textContent!) as { twists: number; disabled: string[]; custom: { from: string; to: string }[] };

describe('TwistsPanel', () => {
  it('switches built-in mappings off and on, and counts them', () => {
    render(<Harness />);
    const chip = screen.getByRole('button', { name: 'a→@' });
    expect(chip.getAttribute('aria-pressed')).toBe('true');
    // "On" counts the mappings that can apply: switched on and not skipped under these rules (a skipped one says so in its tip).
    const usable = () => document.querySelectorAll('button.mapping[aria-pressed="true"]:not(.blocked)').length;
    const skipped = BUILT_IN_MAPPINGS.length - usable();
    expect(skipped).toBeGreaterThan(0); // the defaults avoid pinky stretches, so "l→!" and friends are skipped
    expect(screen.getByText(`${usable()} on`)).toBeTruthy();
    fireEvent.click(chip);
    expect(state().disabled).toEqual(['a>@']);
    expect(chip.getAttribute('aria-pressed')).toBe('false');
    expect(screen.getByText(`${BUILT_IN_MAPPINGS.length - skipped - 1} on`)).toBeTruthy();
    fireEvent.click(chip);
    expect(state().disabled).toEqual([]);
  });

  it('adds, rejects and removes custom mappings, and resets to the defaults', () => {
    render(<Harness />);
    const replace = screen.getByLabelText('Replace') as HTMLInputElement;
    const withField = screen.getByLabelText('With') as HTMLInputElement;
    const add = screen.getByRole('button', { name: 'Add' });
    const reset = screen.getByRole('button', { name: 'Reset mappings to defaults' });
    expect((reset as HTMLButtonElement).disabled).toBe(true);

    fireEvent.change(replace, { target: { value: 'A' } });
    fireEvent.change(withField, { target: { value: '4' } });
    fireEvent.click(add);
    expect(screen.getByText('a>4 is a built-in swap already, so it needs no custom entry.')).toBeTruthy(); // "A" is lowercased first, and a>4 is built in

    fireEvent.change(replace, { target: { value: 'cat' } });
    fireEvent.change(withField, { target: { value: 'K@' } });
    fireEvent.click(add);
    expect(screen.getByText(/lowercase letters only/)).toBeTruthy();
    expect(state().custom).toEqual([]);

    fireEvent.change(withField, { target: { value: 'k@' } });
    fireEvent.click(add);
    expect(state().custom).toEqual([{ from: 'cat', to: 'k@' }]);
    expect(replace.value).toBe('');
    expect(screen.queryByText(/lowercase letters only/)).toBeNull();
    expect((reset as HTMLButtonElement).disabled).toBe(false);

    fireEvent.click(screen.getByRole('button', { name: 'Remove cat to k@' }));
    expect(state().custom).toEqual([]);

    fireEvent.click(screen.getByRole('button', { name: 'e→3' }));
    fireEvent.click(reset);
    expect(state()).toMatchObject({ disabled: [], custom: [] });
  });

  it('explains mappings the site rules block, and sets the minimum swaps', () => {
    render(<Harness req={{ ...DEFAULT_REQUIREMENTS, allowedSymbols: '@', avoidPinkyStretch: true }} />);
    expect(screen.getByRole('button', { name: 'a→@' }).title).toMatch(/On: click to skip/);
    expect(screen.getByRole('button', { name: 's→$' }).title).toMatch(/not an allowed symbol/);
    cleanup();
    render(<Harness req={{ ...DEFAULT_REQUIREMENTS, allowedSymbols: '!$', avoidPinkyStretch: true }} />);
    expect(screen.getByRole('button', { name: 'l→!' }).title).toMatch(/pinky stretch/);
    const swaps = within(screen.getByText('Minimum swaps').closest('fieldset')!);
    fireEvent.click(swaps.getByRole('button', { name: '3' }));
    expect(state().twists).toBe(3);
    fireEvent.click(swaps.getByRole('button', { name: 'None' }));
    expect(state().twists).toBe(0);
  });

  it('explains that a mapping whose output is the separator is skipped: a swap never produces it', () => {
    render(<Harness req={{ ...DEFAULT_REQUIREMENTS, separator: '$', allowedSymbols: '!@#$' }} />);
    expect(screen.getByRole('button', { name: 's→$' }).title).toMatch(/is the separator/);
    expect(screen.getByRole('button', { name: 'a→@' }).title).toMatch(/On: click to skip/);
    cleanup();
    render(<Harness req={{ ...DEFAULT_REQUIREMENTS, separator: 'auto', allowedSymbols: '!@#$;' }} />); // auto resolves to a space here, which no swap makes anyway
    expect(screen.getByRole('button', { name: 's→$' }).title).toMatch(/On: click to skip/);
  });

  it('disables mappings that cannot apply to the sentence', () => {
    const relevant = relevantTo(['sally', 'eats', 'sweets']);
    expect(relevant({ from: 'ee' })).toBe(true);
    expect(relevant({ from: 'ph' })).toBe(false);
    // Shrinking can bring a mapping's letters together, and easing respells a word: neither swap is greyed.
    expect(relevantTo(['totems', 'cookies'])({ from: 'tt' })).toBe(true); // "ttms"
    expect(relevantTo(['totems', 'cookies'])({ from: 'cks' })).toBe(true); // "cks"
    expect(relevantTo(['totems', 'cookies'])({ from: 'st' })).toBe(false); // never in that order
    expect(easedText('tweak')).toBe('tweek');
    expect(relevantTo(['tweak'], true)({ from: 'ee' })).toBe(true);
    expect(relevantTo(['tweak'])({ from: 'ee' })).toBe(false); // deliberate swaps off: typed as written
    render(<Harness relevant={relevant} />);
    const ph = screen.getByRole('button', { name: 'ph→f' }) as HTMLButtonElement;
    expect(ph.disabled).toBe(true);
    expect(ph.title).toMatch(/not in the sentence/);
    expect((screen.getByRole('button', { name: 'ee→ea' }) as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(ph);
    expect(state().disabled).toEqual([]); // a disabled chip cannot be toggled
  });

  it('finds the words a swap could land in for any sentence in the box, drawn or custom', () => {
    const noun = MADE_UP_NOUNS.find((w) => w === w.toLowerCase())!;
    expect(swapWords('3 red foxes nap', 0, undefined)).toEqual(['3', 'red', 'foxes', 'nap']); // no batch yet: the box's own words
    expect(swapWords('3 red foxes nap', 0, ['7', 'red', noun, 'nap'])).toEqual(['7', 'red', noun, 'nap']); // the batch's sentence, made-up noun and all, when made from this box
    expect(swapWords('3 red foxes nap', 1, undefined)).toBeUndefined(); // a made-up noun still to come may bring letters in: grey nothing
    expect(swapWords('My brother sang', 1, undefined)).toEqual(['my', 'brother', 'sang']); // no noun on the list to replace, so none can come
    expect(swapWords('   ', 0, undefined)).toBeUndefined();
    expect(swapWords('trio boats', 1, undefined)).toBeUndefined(); // "trio" is typed, so not one of the made-up nouns asked for: one may still come
  });
});
