// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useState } from 'react';
import { defaultSentenceOptions, fromSentence, type SentenceOptions } from '../lib/fromSentence';
import { defaultRequirements } from '../lib/generate';
import { seeded } from '../lib/testRandom';
import { FittingOptions, SentenceField } from './Sentence';
import { SentenceStrength } from './StrengthPanel';
import { limits } from '../lib/catalog';


afterEach(cleanup);

function Harness() {
  const [options, setOptions] = useState<SentenceOptions>(defaultSentenceOptions());
  return (
    <>
      <FittingOptions options={options} onOptionsChange={setOptions} />
      <output data-testid="opts">{JSON.stringify(options)}</output>
    </>
  );
}
const opts = () => JSON.parse(screen.getByTestId('opts').textContent!) as SentenceOptions;

describe('FittingOptions', () => {
  it('is a card of its own that edits every option, with no sentence field', () => {
    render(<Harness />);
    expect(screen.getByRole('heading', { name: 'Fitting the sentence' })).toBeTruthy();
    expect(screen.queryByRole('textbox')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'First + last' }));
    expect(opts().shrink).toBe('ends');
    expect(screen.getByRole('button', { name: 'First + last' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByText(/jupiter → jr, piece → pc/)).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Shrink words of'), { target: { value: '4' } });
    expect(opts().shrinkFrom).toBe(4);
    fireEvent.click(screen.getByRole('checkbox', { name: /Small words become/ }));
    expect(opts().smallWordInitials).toBe(false);
    fireEvent.click(screen.getByRole('checkbox', { name: /Short targets may drop/ }));
    expect(opts().allowDropping).toBe(false);
    fireEvent.change(screen.getByLabelText('Compress toward (characters)'), { target: { value: '12' } });
    expect(opts().targetLength).toBe(12);
    fireEvent.change(screen.getByLabelText('Compress toward (characters)'), { target: { value: '' } });
    expect(opts().targetLength).toBeNull();
  });

  it('submits the sentence box on Enter, leaves Enter to an IME while it composes, keeps one line, and caps it', () => {
    const onSubmit = vi.fn();
    const onChange = vi.fn();
    render(<SentenceField value="sleepy otters" onChange={onChange} onSubmit={onSubmit} />);
    const field = screen.getByTestId('sentence') as HTMLTextAreaElement;
    expect(field.disabled).toBe(false); // typed in before anything is generated, too
    fireEvent.keyDown(field, { key: 'a' });
    expect(onSubmit).not.toHaveBeenCalled();
    fireEvent.keyDown(field, { key: 'Enter', isComposing: true });
    expect(onSubmit).not.toHaveBeenCalled();
    fireEvent.keyDown(field, { key: 'Enter' });
    expect(onSubmit).toHaveBeenCalledOnce();
    fireEvent.change(field, { target: { value: 'sleepy\n otters' } });
    expect(onChange).toHaveBeenCalledWith('sleepy otters');
    expect(field.maxLength).toBe(limits().maxHintLength);
  });

  it('controls padding and its length tag', () => {
    render(<Harness />);
    const tag = screen.getByLabelText('Length tag at the end of the padding') as HTMLSelectElement;
    fireEvent.change(tag, { target: { value: 'factor' } });
    expect(opts().lengthTag).toBe('factor');
    fireEvent.click(screen.getByRole('checkbox', { name: /Pad a sentence/ }));
    expect(opts().padding).toBe(false);
    expect(tag.disabled).toBe(true);
  });

  it('says when the site allows none of the length tag\'s symbols, so padding goes untagged', () => {
    const show = (lengthTag: SentenceOptions['lengthTag'], allowedSymbols: string, padding = true) =>
      render(<FittingOptions options={{ ...defaultSentenceOptions(), lengthTag, padding }} onOptionsChange={() => {}} req={{ ...defaultRequirements(), allowedSymbols }} />);
    const note = () => screen.queryByText(/so padding goes without a tag here/);
    show('total', '!@#$%');
    expect(note()).toBeNull();
    cleanup();
    show('total', '!@');
    expect(note()!.textContent).toBe('The site allows none of “%” “$” “#” (without a pinky stretch), so padding goes without a tag here.');
    cleanup();
    show('factor', '!#');
    expect(note()!.textContent).toMatch(/^The site allows none of “@”/);
    cleanup();
    show('none', '');
    expect(note()).toBeNull();
    cleanup();
    show('total', '', false); // no padding, nothing to say
    expect(note()).toBeNull();
  });

  it('summarises the random bits across the batch', () => {
    const r = fromSentence('the otters eat their salad at noon', { ...defaultRequirements(), twists: 2, count: 4 }, undefined, { rng: seeded(6) });
    render(<SentenceStrength suggestions={r.suggestions} sentence="the otters eat their salad at noon" />);
    const heading = screen.getByRole('heading', { name: 'Bits for your sentence' });
    const shown = screen.getByTestId('sentence-in-question');
    expect(shown.textContent).toBe('the otters eat their salad at noon');
    expect(heading.compareDocumentPosition(shown) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy(); // directly below the heading
    const lo = Math.min(...r.suggestions.map((s) => s.bits)).toFixed(1);
    expect(screen.getByText(new RegExp(`That gives ${lo.replace('.', '[.]')}`))).toBeTruthy();
  });

  it('speaks of a drawn sentence the rules no longer draw as the tool\'s, not the user\'s', () => {
    const r = fromSentence('the otters eat their salad at noon', { ...defaultRequirements(), count: 2 }, undefined, { rng: seeded(6) });
    render(<SentenceStrength suggestions={r.suggestions} sentence="the otters eat their salad at noon" drawn />);
    expect(screen.getByRole('heading', { name: 'Bits for this sentence' })).toBeTruthy();
    expect(screen.getByText(/these rules would not draw its shape/)).toBeTruthy();
    expect(screen.queryByText(/someone who knows you/)).toBeNull();
  });
});
