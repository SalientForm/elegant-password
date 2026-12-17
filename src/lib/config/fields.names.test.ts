import { describe, expect, it } from 'vitest';
import { appModes, comfortChoices, lengthTagChoices, separatorKinds, shrinkChoices, sortChoices } from '../choices';
import { typingModes } from '../difficulty';
import { strengthPresets } from '../generate';
import { sitePresets } from '../sitePresets';
import { closest, distance, lookup, modeNames, modeName, siteNames, siteName, strengthInputs } from './fields';

/** How names were made from labels before every preset and choice had an id (the old slugOf): "Short max (16)" -> "short-max-16". */
const slugOf = (label: string) =>
  label
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

describe('stable ids', () => {
  // Configurations written before the ids existed named these by their labels' slugs (or by the engine's values):
  // each id is that name, so every one still reads, whatever a label becomes.
  it('name every strength preset and site preset by the slug of its label, as before', () => {
    expect(strengthPresets().map((p) => p.id)).toEqual(strengthPresets().map((p) => slugOf(p.label)));
    expect(strengthPresets().map((p) => p.id)).toEqual(['minimal', 'everyday', 'strong', 'very-strong', 'master-password']);
    expect(sitePresets().map((p) => p.id)).toEqual(sitePresets().map((p) => slugOf(p.label)));
  });

  it('keep "master" for the strongest preset, its name\'s first word, and take nothing else', () => {
    expect(strengthPresets().flatMap((p) => p.aliases)).toEqual(['master']);
    expect(strengthInputs()).toEqual(['minimal', 'everyday', 'strong', 'very-strong', 'master-password', 'master']);
  });

  it('name the typing modes and app modes by their ids, with the label\'s slug where it differs (minimal-quick)', () => {
    expect(typingModes().map((m) => [m.id, ...m.aliases])).toEqual(typingModes().map((m) => (slugOf(m.label) === m.id ? [m.id] : [m.id, slugOf(m.label)])));
    expect(appModes().map((m) => [m.id, ...m.aliases])).toEqual([['sentences']]);
  });

  it('name the separators by their labels\' slugs, and every other choice by its value, with keep for the shrink style that keeps words', () => {
    expect(separatorKinds().map((c) => c.id)).toEqual(separatorKinds().map((c) => slugOf(c.label)));
    for (const choices of [comfortChoices(), sortChoices(), shrinkChoices(), lengthTagChoices()]) expect(choices.map((c) => c.id)).toEqual(choices.map((c) => c.value));
    expect([...comfortChoices(), ...sortChoices(), ...shrinkChoices(), ...lengthTagChoices(), ...separatorKinds()].flatMap((c) => c.aliases)).toEqual(['keep']);
    expect(shrinkChoices().find((c) => c.aliases.includes('keep'))!.aliases).toEqual([slugOf('Keep')]);
  });
});

describe('names', () => {
  it('names the site presets by their ids, as the spec lists them', () => {
    expect(siteNames().map((s) => s.name)).toEqual(['typical-site', 'no-spaces', 'no-symbols', 'short-max-16', '8-20-few-symbols', 'nist-passphrase']);
    expect(siteNames().map((s) => s.value)).toEqual(sitePresets());
    expect(siteName(sitePresets()[3]!)).toBe('short-max-16');
  });

  it('names the typing modes by id, with Minimal-quick also accepted for quick', () => {
    expect(modeNames().map((m) => [m.name, ...m.aliases])).toEqual([['two-finger'], ['ten-finger'], ['one-handed'], ['quick', 'minimal-quick']]);
    expect(modeName('quick')).toBe('quick');
  });

  it('never gives two things one name', () => {
    for (const names of [modeNames(), siteNames()]) {
      const all = names.flatMap((n) => [n.name, ...n.aliases]);
      expect(new Set(all).size).toBe(all.length);
    }
  });

  it('looks up names and aliases, case and spaces aside', () => {
    expect(lookup('typing mode', modeNames(), ' Minimal-Quick ')).toEqual({ ok: true, value: 'quick', name: 'quick' });
    expect(lookup('site preset', siteNames(), 'no-spaces')).toMatchObject({ ok: true, name: 'no-spaces' });
  });

  it('refuses an unknown name with every name there is and the likeliest one meant', () => {
    const r = lookup('typing mode', modeNames(), 'two-fingers');
    expect(r).toEqual({
      ok: false,
      error: '"two-fingers" is not a typing mode. The typing modes are: two-finger, ten-finger, one-handed, quick (or minimal-quick). Did you mean two-finger?',
    });
    expect(lookup('site preset', siteNames(), 'zzz')).toMatchObject({ ok: false, error: expect.not.stringContaining('Did you mean') });
  });

  it('finds the closest candidate within a third of its length, or by a unique prefix', () => {
    expect(distance('kitten', 'sitting')).toBe(3);
    expect(distance('spcae', 'space')).toBe(1);
    expect(closest('balansed', ['strict', 'balanced', 'relaxed'])).toBe('balanced');
    expect(closest('nist', ['typical-site', 'nist-passphrase'])).toBe('nist-passphrase');
    expect(closest('q', ['quick', 'ten-finger'])).toBe('quick');
    expect(closest('xyzzy', ['strict', 'balanced'])).toBeUndefined();
    expect(closest('', ['a'])).toBeUndefined();
  });

  it('gives up at once on text far longer than every candidate: none is a slip for it, and counting the edits takes a table as large as the text', () => {
    const long = 'x'.repeat(200_000);
    const started = performance.now();
    expect(closest(long, ['two-finger', 'ten-finger', 'one-handed', 'quick'])).toBeUndefined();
    expect(lookup('typing mode', modeNames(), long)).toMatchObject({ ok: false, error: expect.not.stringContaining('Did you mean') });
    expect(performance.now() - started).toBeLessThan(250);
    // Up to twice the longest candidate the edits are still counted: one letter too many is still a slip.
    expect(closest('minimal-quickk', ['quick', 'minimal-quick'])).toBe('minimal-quick');
    expect(closest('quickquickq', ['quick'])).toBeUndefined();
  });
});
