// @vitest-environment jsdom
// A typing mode changed by hand (docs/decisions.md): each option that differs from the
// mode's own says so beside it, with the mode's value, and a button puts it
// back. The Requirement options and the swaps panel together hold every
// option a mode sets.
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { COMFORT_CHOICES } from '../lib/choices';
import { TYPING_MODE_IDS, type TypingMode } from '../lib/difficulty';
import { DEFAULT_REQUIREMENTS, type Requirements } from '../lib/generate';
import { modeLabel, optionValueText, PROFILE_KEYS, PROFILE_LABELS, profileValues, withProfile, type ProfileKey } from '../lib/modeProfiles';
import { RequirementsForm } from './RequirementsForm';
import { TwistsPanel } from './TwistsPanel';

afterEach(cleanup);

function Harness({ initial, typingMode }: { initial: Requirements; typingMode: TypingMode }) {
  const [value, setValue] = useState(initial);
  return (
    <>
      <RequirementsForm value={value} onChange={setValue} typingMode={typingMode} />
      <TwistsPanel req={value} onReqChange={setValue} settings={{ disabled: [], custom: [] }} onSettingsChange={() => {}} typingMode={typingMode} />
      <output data-testid="req">{JSON.stringify(value)}</output>
    </>
  );
}
const shown = () => JSON.parse(screen.getByTestId('req').textContent!) as Requirements;

/** Another value the option may take than the mode's own. */
function otherValue<K extends ProfileKey>(key: K, own: Requirements[K]): Requirements[K] {
  const v = own as unknown;
  const other =
    typeof v === 'boolean'
      ? !v
      : key === 'targetBits'
        ? (v === 60 ? 50 : 60)
        : key === 'comfort'
          ? COMFORT_CHOICES.find((c) => c.value !== v)!.value
          : key === 'separator'
            ? (v === 'auto' ? '' : 'auto')
            : v === 0 ? 1 : 0;
  return other as Requirements[K];
}

describe('a typing mode changed by hand', () => {
  it('says nothing while every option is the mode\'s own', () => {
    for (const mode of TYPING_MODE_IDS) {
      render(<Harness initial={withProfile(DEFAULT_REQUIREMENTS, mode).req} typingMode={mode} />);
      expect(screen.queryByRole('button', { name: /^Put back/ })).toBeNull();
      cleanup();
    }
  });

  it('warns beside each option that differs, with the mode\'s value, and puts it back', { timeout: 30_000 }, () => {
    for (const mode of TYPING_MODE_IDS) {
      const base = withProfile(DEFAULT_REQUIREMENTS, mode).req;
      const own = profileValues(mode, base);
      for (const key of PROFILE_KEYS) {
        render(<Harness initial={{ ...base, [key]: otherValue(key, own[key]) }} typingMode={mode} />);
        const label = `Put back ${PROFILE_LABELS[key]} to ${modeLabel(mode)}'s`;
        expect(screen.getAllByRole('button', { name: /^Put back/ }).map((b) => b.getAttribute('aria-label')), `${mode}, ${key}`).toEqual([label]);
        expect(screen.getByText(`${modeLabel(mode)} sets this to ${optionValueText(key, own[key])}.`)).toBeTruthy();
        fireEvent.click(screen.getByRole('button', { name: label }));
        expect(shown()).toEqual(base);
        expect(screen.queryByRole('button', { name: /^Put back/ })).toBeNull();
        cleanup();
      }
    }
  });

  it('names a value as the form shows it', () => {
    expect(optionValueText('targetBits', 40)).toBe('40 bits (Everyday)');
    expect(optionValueText('targetBits', 45)).toBe('45 bits');
    expect(optionValueText('comfort', 'strict')).toBe('Strict');
    expect(optionValueText('separator', ' ')).toBe('Space');
    expect(optionValueText('separator', 'auto')).toBe('Auto');
    expect(optionValueText('separator', '-')).toBe('"-"');
    expect(optionValueText('madeUp', 0)).toBe('None');
    expect(optionValueText('glue', false)).toBe('Off');
  });
});
