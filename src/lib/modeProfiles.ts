// The options that suit each typing mode. Picking a mode fills these in
// (as a draft, like a site preset); the site's rules, the number of
// suggestions and the swap mappings are never touched. Some options have no
// meaning in a mode (two index fingers have no pinky): the profile sets
// them to their neutral value and the form disables them, with the reason.
// The generator never reads the mode: it reads these options.

import { PROFILE_KEYS } from '../catalog/schema';
import { catalog, derived } from './catalog';
import { comfortLabel, separatorKinds } from './choices';
import { typingModeLabel, type TypingMode } from './difficulty';
import { defaultRequirements, fieldLabels, strengthPresets, type Requirements } from './generate';
import { settleRules, type Settled } from './sitePresets';
import { plain } from './messages';
import { capitalise } from './text';
import type { Comfort } from './grammar';

/** The options a mode sets, in the order the Scoring page lists them (the code's: each is a requirement field). */
export { PROFILE_KEYS };
export type ProfileKey = (typeof PROFILE_KEYS)[number];
/** Each option's label: its field's (presets.json) as a heading, or the heading its field gives (for the deliberate swaps, what they are for). */
export const profileLabels = (): Readonly<Record<ProfileKey, string>> =>
  derived('modeProfiles.labels', (c) => Object.fromEntries(PROFILE_KEYS.map((key) => [key, c.shared.presets.requirementFields[key].heading !== undefined ? plain(c.shared.presets.requirementFields[key].heading!) : capitalise(fieldLabels()[key])])) as Record<ProfileKey, string>);
export type ProfileFields = Pick<Requirements, ProfileKey>;

/** A profile's separator: Automatic, or a space where the site allows one (else Automatic). */
export type ProfileSeparator = 'auto' | 'space-if-allowed';
export type ProfileValues = Omit<ProfileFields, 'separator'> & { separator: ProfileSeparator };

export interface Unused {
  key: ProfileKey;
  /** Why the option has no meaning in the mode, for the form's hint. */
  reason: string;
}

export interface ModeProfile {
  values: ProfileValues;
  unused: readonly Unused[];
}

/** The smallest strength preset: just the site's rules, for Minimal-quick. */
export const minimalBits = () => derived('modeProfiles.minimalBits', () => Math.min(...strengthPresets().map((p) => p.bits)));

// Each value in presets.json's modeProfiles was kept only if it lowered the mode's mean difficulty in
// its own rubric at the Typical site rules (600 suggestions, seeded; see the
// measurement in modeProfiles.test.ts) with bits at or above the target and
// memorability holding up. No mode uses made-up nouns: they are left to the
// user to choose (decided 2026-10-22, first asked for by Dossier). Findings: a space separator (thumb, no travel)
// beats ";" for two fingers, one hand and quick typing alike; a two-letter
// word and glue help two fingers; capital initials helped two fingers only
// beside a made-up noun, and glue helped Minimal-quick only with them, so
// both went with the made-up nouns; strict comfort costs two fingers length
// (smaller pools, longer sentences for the target) but suits one hand; a
// minimum of one swap keeps the cards in a batch different. Ten-finger is
// exactly the defaults: nothing changes for anyone who never picks a mode.
/**
 * Each typing mode's options: presets.json's values over the defaults with
 * the Automatic separator, a strength named by its preset (quick's "minimal")
 * as its bits.
 */
export const modeProfiles = (): Readonly<Record<TypingMode, ModeProfile>> =>
  derived('modeProfiles.profiles', (c) => {
    const defaults = defaultRequirements();
    const base = { ...Object.fromEntries(PROFILE_KEYS.map((key) => [key, defaults[key]])), separator: 'auto' } as ProfileValues;
    return Object.fromEntries(
      Object.entries(c.shared.presets.modeProfiles).map(([mode, { values, unused }]) => {
        const { targetBits, ...rest } = values;
        const bits = typeof targetBits === 'string' ? strengthPresets().find((p) => p.id === targetBits)!.bits : targetBits;
        return [mode, { values: { ...base, ...rest, ...(bits === undefined ? {} : { targetBits: bits }) }, unused: unused.map((u) => ({ key: u.key, reason: plain(u.reason) })) }];
      }),
    ) as unknown as Record<TypingMode, ModeProfile>;
  });

/** A mode's option values under these rules: the separator resolved by whether the site allows spaces. */
export function profileValues(mode: TypingMode, req: Pick<Requirements, 'allowSpaces'>): ProfileFields {
  const { separator, ...rest } = modeProfiles()[mode].values;
  return { ...rest, separator: separator === 'space-if-allowed' && req.allowSpaces ? ' ' : 'auto' };
}

/** The requirements with a mode's options in place, settled like a preset so the form never contradicts itself. */
export function withProfile(req: Requirements, mode: TypingMode): Settled {
  return settleRules({ ...req, ...profileValues(mode, req) }, new Set<keyof Requirements>(PROFILE_KEYS));
}

/** The options whose values differ from the mode's own: the mode, changed by hand. Empty while they still hold what it set. */
export function changedFromProfile(req: Requirements, mode: TypingMode): ProfileKey[] {
  const values = profileValues(mode, req);
  return PROFILE_KEYS.filter((key) => req[key] !== values[key]);
}

/** True while the options still hold what the mode set. */
export const matchesProfile = (req: Requirements, mode: TypingMode): boolean => changedFromProfile(req, mode).length === 0;

/** The options that have no meaning in a mode, with the reason. */
export const unusedIn = (mode: TypingMode): readonly Unused[] => modeProfiles()[mode].unused;

/** How a profile's value reads in the Scoring page's table; "—" for an option the mode does not use. */
export function formatProfileValue(key: ProfileKey, mode: TypingMode): string {
  if (unusedIn(mode).some((u) => u.key === key)) return plain('core.profile.unused');
  const value = modeProfiles()[mode].values[key];
  if (key === 'separator') return plain(value === 'space-if-allowed' ? 'core.profile.spaceIfAllowed' : 'core.profile.auto');
  return optionValueText(key, value as never);
}

/** How an option's value reads, as the form shows it: "40 bits (Everyday)", "Strict", "Space", "None", "On". */
export function optionValueText<K extends ProfileKey>(key: K, value: ProfileFields[K]): string {
  const preset = strengthPresets().find((p) => p.bits === value);
  if (key === 'targetBits') return preset ? plain('core.profile.bitsPreset', { bits: value as number, preset: preset.label }) : plain('core.profile.bits', { bits: value as number });
  if (key === 'comfort') return comfortLabel(value as Comfort);
  if (key === 'separator') return separatorKinds().find((c) => c.value === value)?.label ?? plain('core.text.quote', { text: String(value) });
  if (key === 'twists') return String(value);
  if (key === 'initials' || key === 'shorthand' || key === 'madeUp') return value === 0 ? plain('core.profile.none') : String(value);
  return plain(value ? 'core.profile.on' : 'core.profile.off');
}

export interface ModeMeasure {
  /** Mean difficulty in the mode's own rubric. */
  difficulty: number;
  /** The same passwords scored ten-finger, for comparison. */
  tenFinger: number;
  /** Mean of the cards' own bits (each fitted password with its hint), not the draw's plan. */
  bits: number;
  memorability: number;
  length: number;
}

/**
 * What each mode's options measure at the Typical site rules: the means
 * over `n` suggestions per mode, from the measurement in
 * modeProfiles.test.ts (measures.json: `pnpm measure:modes` reruns it and
 * writes the file). `defaults` is the ten-finger options scored in each
 * mode, the yardstick a profile has to beat.
 */
export const modeMeasures = (): {
  readonly asOf: string;
  readonly n: number;
  readonly rules: string;
  readonly defaults: Readonly<Record<TypingMode, number>>;
  readonly byMode: Readonly<Record<TypingMode, Readonly<ModeMeasure>>>;
} => catalog().shared.measures;

/** A mode's label, for tables and hints. */
export const modeLabel = (mode: TypingMode) => typingModeLabel(mode);
