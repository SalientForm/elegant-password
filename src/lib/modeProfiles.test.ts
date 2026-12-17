import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { defaultTypingMode, difficultyIn, typingModeIds, type TypingMode } from './difficulty';
import { defaultRequirements, ruleProblems, strengthPresets, type Requirements } from './generate';
import { generate } from './engine';
import { formatProfileValue, matchesProfile, modeMeasures, modeProfiles, PROFILE_KEYS, profileValues, unusedIn, withProfile } from './modeProfiles';
import { RULE_KEYS, sitePresets, withRules } from './sitePresets';
import { seeded } from './testRandom';

describe('mode profiles', () => {
  it('ten-finger is exactly the defaults, so nothing changes for anyone who never picks a mode', () => {
    expect(withProfile(defaultRequirements(), 'ten-finger')).toEqual({ req: defaultRequirements(), notes: [] });
    expect(matchesProfile(defaultRequirements(), defaultTypingMode())).toBe(true);
  });

  it('set only strength, comfort and style: the site rules, the count and the rest stay as they were', () => {
    const mine: Requirements = { ...defaultRequirements(), minLength: 10, maxLength: 20, minDigits: 2, allowedSymbols: '#@', allowSpaces: false, count: 7 };
    for (const mode of typingModeIds()) {
      const { req } = withProfile(mine, mode);
      for (const key of RULE_KEYS) expect(req[key], `${mode}: ${key}`).toEqual(mine[key]);
      for (const key of Object.keys(mine) as (keyof Requirements)[]) {
        if (!(PROFILE_KEYS as readonly string[]).includes(key)) expect(req[key], `${mode}: ${key}`).toEqual(mine[key]);
      }
    }
  });

  it('are valid at every site preset and make passwords that meet its rules', () => {
    for (const mode of typingModeIds()) {
      for (const p of sitePresets()) {
        const { req, notes } = withProfile(withRules(defaultRequirements(), p.rules), mode);
        expect(ruleProblems(req), `${mode} at ${p.label}`).toEqual([]);
        expect(notes, `${mode} at ${p.label}`).toEqual([]);
        const r = generate({ ...req, count: 3 }, { rng: seeded(3) });
        expect(r.suggestions.length, `${mode} at ${p.label}`).toBeGreaterThan(0);
        for (const s of r.suggestions) expect(s.checks.every((c) => c.met), `${mode} at ${p.label}: ${s.password}`).toBe(true);
      }
    }
  });

  it('match until one option is edited away, and the other modes never match', () => {
    const r = withProfile(defaultRequirements(), 'one-handed').req;
    expect(matchesProfile(r, 'one-handed')).toBe(true);
    expect(matchesProfile(r, 'ten-finger')).toBe(false);
    expect(matchesProfile({ ...r, twists: 3 }, 'one-handed')).toBe(false);
    expect(matchesProfile(withProfile({ ...r, twists: 3 }, 'one-handed').req, 'one-handed')).toBe(true);
    // The separator a profile asks for depends on the site: a space where allowed, else Automatic.
    expect(profileValues('two-finger', { allowSpaces: true }).separator).toBe(' ');
    expect(profileValues('two-finger', { allowSpaces: false }).separator).toBe('auto');
    expect(matchesProfile(withProfile({ ...defaultRequirements(), allowSpaces: false }, 'two-finger').req, 'two-finger')).toBe(true);
  });

  it('no mode uses made-up nouns: they are left for the user to choose', () => {
    for (const mode of typingModeIds()) expect(withProfile(defaultRequirements(), mode).req.madeUp, mode).toBe(0);
  });

  it('two-finger has no use for the pinky rule or deliberate swaps; the other modes use every option', () => {
    expect(unusedIn('two-finger').map((u) => u.key)).toEqual(['avoidPinkyStretch', 'easeSwaps']);
    for (const u of unusedIn('two-finger')) expect(modeProfiles()['two-finger'].values[u.key]).toBe(false); // their neutral value
    for (const mode of ['ten-finger', 'one-handed', 'quick'] as const) expect(unusedIn(mode)).toEqual([]);
    expect(formatProfileValue('avoidPinkyStretch', 'two-finger')).toBe('—');
    expect(formatProfileValue('avoidPinkyStretch', 'one-handed')).toBe('On');
    expect(formatProfileValue('targetBits', 'quick')).toBe('4 bits (Minimal)');
    expect(formatProfileValue('targetBits', 'ten-finger')).toBe('40 bits (Everyday)');
    expect(formatProfileValue('separator', 'two-finger')).toBe('Space if allowed, else Auto');
    expect(formatProfileValue('comfort', 'one-handed')).toBe('Strict');
    expect(formatProfileValue('madeUp', 'quick')).toBe('None');
    expect(formatProfileValue('initials', 'quick')).toBe('None');
  });

  it("Minimal-quick's target is the Minimal preset, below the yellow band, and the measured figures are filled in", () => {
    expect(strengthPresets()[0]).toMatchObject({ label: 'Minimal', bits: modeProfiles().quick.values.targetBits });
    expect(modeProfiles().quick.values.shortest).toBe(true);
    expect(modeProfiles()['one-handed'].values.shiftReach).toBe(true);
    for (const mode of typingModeIds()) {
      const m = modeMeasures().byMode[mode];
      expect(m.difficulty, mode).toBeGreaterThan(0);
      expect(modeMeasures().defaults[mode], mode).toBeGreaterThan(0);
      // The tuning rule: a mode's options make its passwords easier in its own rubric than the defaults are, at the target's strength.
      if (mode !== defaultTypingMode()) expect(m.difficulty, `${mode} easier than the defaults`).toBeLessThan(modeMeasures().defaults[mode]);
      expect(m.bits, `${mode} meets its target`).toBeGreaterThanOrEqual(modeProfiles()[mode].values.targetBits);
    }
  });
});

/** The means over `batches` × `count` suggestions of these requirements, scored in every mode. */
export function measure(req: Requirements, batches: number, count: number) {
  const sums = { tenFinger: 0, bits: 0, memorability: 0, length: 0, n: 0 };
  const byMode = Object.fromEntries(typingModeIds().map((m) => [m, 0])) as Record<TypingMode, number>;
  for (let k = 0; k < batches; k++) {
    const r = generate({ ...req, count }, { rng: seeded(1000 + k) });
    for (const s of r.suggestions) {
      sums.n++;
      sums.bits += s.bits; // the card's own figure, from the fitted password and its hint: what each card shows
      sums.memorability += s.memorability;
      sums.length += s.password.length;
      for (const m of typingModeIds()) byMode[m] += difficultyIn(s.password, s.difficulty, m).score;
    }
  }
  const mean = (v: number) => Math.round((v / sums.n) * 10) / 10;
  return { n: sums.n, bits: mean(sums.bits), memorability: mean(sums.memorability), length: mean(sums.length), difficulty: Object.fromEntries(typingModeIds().map((m) => [m, mean(byMode[m])])) as Record<TypingMode, number> };
}

/** The catalogue's file the measurement writes. */
const MEASURES_FILE = fileURLToPath(new URL('../catalog/shared/measures.json', import.meta.url));

/** JSON as the catalogue's files are written: an object or list on one line when it fits in 120 columns, else one entry a line. */
function compactJson(value: unknown, indent = 0, prefix = ''): string {
  const inline = (v: unknown): string =>
    Array.isArray(v) ? `[${v.map(inline).join(', ')}]` : v && typeof v === 'object' ? (Object.keys(v).length ? `{ ${Object.entries(v).map(([k, x]) => `${JSON.stringify(k)}: ${inline(x)}`).join(', ')} }` : '{}') : JSON.stringify(v);
  const one = inline(value);
  if (!value || typeof value !== 'object' || ' '.repeat(indent).length + prefix.length + one.length <= 120 || !Object.keys(value).length) return one;
  const pad = ' '.repeat(indent + 2);
  const lines = Array.isArray(value)
    ? value.map((x) => pad + compactJson(x, indent + 2))
    : Object.entries(value).map(([k, x]) => `${pad}${JSON.stringify(k)}: ${compactJson(x, indent + 2, `${JSON.stringify(k)}: `)}`);
  return `${Array.isArray(value) ? '[' : '{'}\n${lines.join(',\n')}\n${' '.repeat(indent)}${Array.isArray(value) ? ']' : '}'}`;
}

describe('measured', () => {
  // pnpm measure:modes: prints the figures and writes them to the catalogue's measures.json, which modeMeasures() reads.
  it.skipIf(!process.env.MEASURE_MODES)("each mode's options at the Typical site rules, against the defaults scored in that mode", () => {
    const batches = 120;
    const count = 5;
    const defaults = measure(defaultRequirements(), batches, count);
    const out = {
      asOf: new Date().toISOString().slice(0, 10),
      n: defaults.n,
      rules: 'Typical site',
      defaults: defaults.difficulty,
      byMode: Object.fromEntries(
        typingModeIds().map((mode) => {
          const m = measure(withProfile(defaultRequirements(), mode).req, batches, count);
          return [mode, { difficulty: m.difficulty[mode], tenFinger: m.difficulty['ten-finger'], bits: m.bits, memorability: m.memorability, length: m.length }];
        }),
      ),
    };
    console.log(`measures.json = ${JSON.stringify(out, null, 2)}`);
    fs.writeFileSync(MEASURES_FILE, `${compactJson(out)}\n`);
    expect(out.n).toBe(batches * count);
  }, 60_000);
});
