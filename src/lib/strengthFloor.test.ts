// Strength against the bits (audit L17). Strength's attacker knows less
// than the bits' attacker, who knows this tool, so Strength should not read
// lower. Where it may, and why, is in docs/decisions.md (Scoring); these
// tests hold the rest. Strength itself never sees the tool's lists; the
// tests use them to check it.
import { describe, expect, it } from 'vitest';
import { DEFAULT_REQUIREMENTS, type Requirements } from './generate';
import { generate } from './engine';
import { catalog } from './catalog';
import { madeUpNouns, pools, twoLettersOf } from './grammar';
import { activeMappings, DEFAULT_MAPPING_SETTINGS } from './mappingSettings';
import { MINIMAL_BITS, MODE_PROFILES, withProfile } from './modeProfiles';
import { letterBits } from './strength';
import { seeded } from './testRandom';
import type { TypingMode } from './difficulty';

const mappings = activeMappings(DEFAULT_MAPPING_SETTINGS);
const MODES = Object.keys(MODE_PROFILES) as TypingMode[];
const BATCHES = 20;
const mean = (xs: readonly number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
const hasVowel = (w: string) => [...w.toLowerCase()].some((c) => catalog().language.language.strengthVowels.includes(c));

/**
 * Every card of seeded batches: Strength, the card's bits, the separator's draw, and the exact figure (the plan's bits
 * plus the card's swap bits, when lower: the card's bits ignore the length window).
 */
function cards(req: Requirements) {
  return Array.from({ length: BATCHES }, (_, i) => generate(req, { mappings, rng: seeded(1 + i * 7919) })).flatMap((r) =>
    r.suggestions.map((s) => ({ password: s.password, strength: s.strength, bits: s.bits, draw: s.separatorBits, exact: Math.min(s.bits, r.plan!.bits + s.twistBits) })),
  );
}

describe('Strength against the bits', { timeout: 60_000 }, () => {
  it('reads the made-up nouns at least their pick on average, where the English reading fell short', () => {
    const madeUp = madeUpNouns();
    const pick = Math.log2(madeUp.length);
    expect(mean(madeUp.map((w) => letterBits(w)))).toBeGreaterThan(pick);
    expect(mean(madeUp.map((w) => letterBits(w, true)))).toBeLessThan(pick); // read as English, as before
  });

  it('reads every two-letter form with no vowel above its pick', () => {
    for (const comfort of ['strict', 'balanced', 'relaxed'] as const) {
      for (const [slot, words] of Object.entries(pools(comfort, 1))) {
        if (slot === 'num' || slot === 'and') continue;
        const forms = twoLettersOf(words);
        for (const form of forms.filter((f) => !hasVowel(f))) expect(letterBits(form), `${comfort} ${slot} ${form}`).toBeGreaterThan(Math.log2(forms.length));
      }
    }
  });

  // Auto's separator draw goes on the bits, not on Strength, which reads the separator as one pick of 32 symbols as it
  // always has: the bounds below are against the bits less the draw, and, with the draw, the measured figures in
  // docs/decisions.md (Scoring).
  it('is never below the exact figure less the separator\'s draw in a shortest plan, made-up nouns or not', () => {
    for (const mode of MODES) {
      const base = withProfile(DEFAULT_REQUIREMENTS, mode).req;
      for (const madeUp of [0, 2]) {
        for (const c of cards({ ...base, targetBits: MINIMAL_BITS, shortest: true, madeUp })) expect(c.strength, `${mode} ${c.password}`).toBeGreaterThanOrEqual(c.exact - c.draw - 1e-9);
      }
    }
  });

  it('without made-up nouns, outside shortest plans, is below the card\'s bits less the draw for at most 3 % of cards, by at most 4.5 bits, and below the bits for at most 13 %, by at most 8', () => {
    for (const mode of MODES.filter((m) => !MODE_PROFILES[m].values.shortest)) {
      const base = withProfile(DEFAULT_REQUIREMENTS, mode).req;
      for (const shape of [{}, { initials: 3 }, { shorthand: 3 }, { glue: true }]) {
        const all = cards({ ...base, ...shape });
        const label = `${mode} ${JSON.stringify(shape)}`;
        const belowLessDraw = all.filter((c) => c.strength < c.bits - c.draw - 1e-9);
        expect(belowLessDraw.length / all.length, label).toBeLessThanOrEqual(0.03);
        for (const c of belowLessDraw) expect(c.bits - c.draw - c.strength, `${label} ${c.password}`).toBeLessThanOrEqual(4.5);
        const below = all.filter((c) => c.strength < c.bits - 1e-9);
        expect(below.length / all.length, label).toBeLessThanOrEqual(0.13);
        for (const c of below) expect(c.bits - c.strength, `${label} ${c.password}`).toBeLessThanOrEqual(8);
      }
    }
  });
});
