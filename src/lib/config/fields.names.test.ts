import { describe, expect, it } from 'vitest';
import { APP_MODES, COMFORT_CHOICES, LENGTH_TAG_CHOICES, SEPARATOR_KINDS, SHRINK_CHOICES, SORT_CHOICES } from '../choices';
import { TYPING_MODES } from '../difficulty';
import { STRENGTH_PRESETS } from '../generate';
import { SITE_PRESETS } from '../sitePresets';
import { closest, distance, lookup, MODE_NAMES, modeName, SITE_NAMES, siteName, STRENGTH_INPUTS } from './fields';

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
    expect(STRENGTH_PRESETS.map((p) => p.id)).toEqual(STRENGTH_PRESETS.map((p) => slugOf(p.label)));
    expect(STRENGTH_PRESETS.map((p) => p.id)).toEqual(['minimal', 'everyday', 'strong', 'very-strong', 'master-password']);
    expect(SITE_PRESETS.map((p) => p.id)).toEqual(SITE_PRESETS.map((p) => slugOf(p.label)));
  });

  it('keep "master" for the strongest preset, its name\'s first word, and take nothing else', () => {
    expect(STRENGTH_PRESETS.flatMap((p) => p.aliases)).toEqual(['master']);
    expect(STRENGTH_INPUTS).toEqual(['minimal', 'everyday', 'strong', 'very-strong', 'master-password', 'master']);
  });

  it('name the typing modes and app modes by their ids, with the label\'s slug where it differs (minimal-quick)', () => {
    expect(TYPING_MODES.map((m) => [m.id, ...m.aliases])).toEqual(TYPING_MODES.map((m) => (slugOf(m.label) === m.id ? [m.id] : [m.id, slugOf(m.label)])));
    expect(APP_MODES.map((m) => [m.id, ...m.aliases])).toEqual([['sentences']]);
  });

  it('name the separators by their labels\' slugs, and every other choice by its value, with keep for the shrink style that keeps words', () => {
    expect(SEPARATOR_KINDS.map((c) => c.id)).toEqual(SEPARATOR_KINDS.map((c) => slugOf(c.label)));
    for (const choices of [COMFORT_CHOICES, SORT_CHOICES, SHRINK_CHOICES, LENGTH_TAG_CHOICES]) expect(choices.map((c) => c.id)).toEqual(choices.map((c) => c.value));
    expect([...COMFORT_CHOICES, ...SORT_CHOICES, ...SHRINK_CHOICES, ...LENGTH_TAG_CHOICES, ...SEPARATOR_KINDS].flatMap((c) => c.aliases)).toEqual(['keep']);
    expect(SHRINK_CHOICES.find((c) => c.aliases.includes('keep'))!.aliases).toEqual([slugOf('Keep')]);
  });
});

describe('names', () => {
  it('names the site presets by their ids, as the spec lists them', () => {
    expect(SITE_NAMES.map((s) => s.name)).toEqual(['typical-site', 'no-spaces', 'no-symbols', 'short-max-16', '8-20-few-symbols', 'nist-passphrase']);
    expect(SITE_NAMES.map((s) => s.value)).toEqual(SITE_PRESETS);
    expect(siteName(SITE_PRESETS[3]!)).toBe('short-max-16');
  });

  it('names the typing modes by id, with Minimal-quick also accepted for quick', () => {
    expect(MODE_NAMES.map((m) => [m.name, ...m.aliases])).toEqual([['two-finger'], ['ten-finger'], ['one-handed'], ['quick', 'minimal-quick']]);
    expect(modeName('quick')).toBe('quick');
  });

  it('never gives two things one name', () => {
    for (const names of [MODE_NAMES, SITE_NAMES]) {
      const all = names.flatMap((n) => [n.name, ...n.aliases]);
      expect(new Set(all).size).toBe(all.length);
    }
  });

  it('looks up names and aliases, case and spaces aside', () => {
    expect(lookup('typing mode', MODE_NAMES, ' Minimal-Quick ')).toEqual({ ok: true, value: 'quick', name: 'quick' });
    expect(lookup('site preset', SITE_NAMES, 'no-spaces')).toMatchObject({ ok: true, name: 'no-spaces' });
  });

  it('refuses an unknown name with every name there is and the likeliest one meant', () => {
    const r = lookup('typing mode', MODE_NAMES, 'two-fingers');
    expect(r).toEqual({
      ok: false,
      error: '"two-fingers" is not a typing mode. The typing modes are: two-finger, ten-finger, one-handed, quick (or minimal-quick). Did you mean two-finger?',
    });
    expect(lookup('site preset', SITE_NAMES, 'zzz')).toMatchObject({ ok: false, error: expect.not.stringContaining('Did you mean') });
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
    expect(lookup('typing mode', MODE_NAMES, long)).toMatchObject({ ok: false, error: expect.not.stringContaining('Did you mean') });
    expect(performance.now() - started).toBeLessThan(250);
    // Up to twice the longest candidate the edits are still counted: one letter too many is still a slip.
    expect(closest('minimal-quickk', ['quick', 'minimal-quick'])).toBe('minimal-quick');
    expect(closest('quickquickq', ['quick'])).toBeUndefined();
  });
});
