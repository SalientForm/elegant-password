// The settings tep generates from, layered from lowest to highest (spec
// §5.1): the defaults, the config file, then the flags. The core layers
// the configuration's settings (src/lib/config/resolve.ts), each value
// with its source; tep adds its count and order, the count's default at a
// terminal, and its own words for what the layering found. Nothing is
// fixed to fit: what contradicts itself is reported by the caller, in full.
//
// And where each setting's value came from, so every message can say it:
// "from --max-length", "from tep.yml line 7 (rules.max-length)", "from the
// short-max-16 site preset (chosen by --site)", "line 3 of the review". And
// how to change it, in the same terms.

import { modeName } from '../lib/config/names';
import { emptyLayer as coreEmptyLayer, layerSettings, unusedNote, type Layer as CoreLayer, type Origin, type RulesTextRefusal } from '../lib/config/resolve';
import type { TypingMode } from '../lib/difficulty';
import type { GenerationSettings } from '../lib/pipeline';
import { DEFAULT_SORT, type SortOrder } from '../lib/sort';
import { usageError } from './errors';
import { COUNT_AT_TERMINAL, COUNT_PIPED, keyPath, type CliField } from './fields';

/** Where tep was told a value: the core's layering (src/lib/config/resolve.ts) adds the defaults and presets. */
export type Given =
  /** The count's default, which depends on whether output goes to a terminal. */
  | { kind: 'terminal'; tty: boolean }
  | { kind: 'flag'; flag: string }
  | { kind: 'file'; file: string; line: number; key: string }
  | { kind: 'wizard'; line: number; label: string };

export type Source = Origin<Given>;

/** Where a value came from, as a phrase that follows "from". */
export function describeSource(s: Source): string {
  switch (s.kind) {
    case 'default':
      return 'the default';
    case 'terminal':
      return s.tty ? 'the default at a terminal' : 'the default when output is piped';
    case 'flag':
      return s.flag;
    case 'file':
      return `${s.file} line ${s.line} (${s.key})`;
    case 'site':
      return `the ${s.preset} site preset${s.via.kind === 'default' ? '' : `, chosen by ${describeSource(s.via)}`}`;
    case 'mode':
      return `the ${modeName(s.mode)} typing mode's preset${s.via.kind === 'default' ? ', the default typing mode' : `, chosen by ${describeSource(s.via)}`}`;
    case 'rules-text':
      return `the rules text given to ${describeSource(s.via)}`;
    case 'wizard':
      return `line ${s.line} (${s.label})`;
  }
}

/** Whether the user set this value themselves, rather than a default or a preset filling it in. */
export const isExplicit = (s: Source) => s.kind === 'flag' || s.kind === 'file' || s.kind === 'wizard' || s.kind === 'rules-text';

/** The file a value traces back to, if any: a preset chosen in a file is changed in that file. */
function fileOf(s: Source): string | undefined {
  if (s.kind === 'file') return s.file;
  if (s.kind === 'site' || s.kind === 'mode' || s.kind === 'rules-text') return fileOf(s.via);
  return undefined;
}

/**
 * How to change a setting whose value came from `s`, in the terms the user
 * used: the flag, the key in their file, or the review line. A preset's
 * value is overridden where the preset was chosen.
 */
export function howToChange(f: CliField, s: Source): string {
  if (s.kind === 'wizard') return `line ${s.line}`;
  if (s.kind === 'file') return `${keyPath(f)} in ${s.file} (line ${s.line})`;
  if (s.kind === 'flag') return `--${f.name}`;
  const file = fileOf(s);
  return file ? `--${f.name}, or ${keyPath(f)} in ${file}` : `--${f.name}`;
}

/** What one layer (a config file, or the flags) says. Only what it states. */
export type Layer = CoreLayer<Source>;

export const emptyLayer = (): Layer => coreEmptyLayer<Source>();

export interface Resolved {
  generation: GenerationSettings;
  typingMode: TypingMode;
  sort: SortOrder;
  count: number;
  /** Where each field's value came from, by field name, plus "mode" for the typing mode. */
  sources: Record<string, Source>;
  /** What the rules text was read as, to say on stderr. */
  notes: string[];
  /** Options set by hand that the typing mode has no use for. */
  warnings: string[];
}

export interface ResolveEnv {
  /** Whether stdout is a terminal: it decides the count's default. */
  tty: boolean;
  /** The user's own sentence; undefined to draw one. */
  sentence?: string;
}

export function resolve(file: Layer | undefined, flags: Layer, env: ResolveEnv): Resolved {
  const layered = layerSettings<Given>(file, flags);
  if (!layered.ok) throw rulesTextRefused(layered.refused);
  const { req, typingMode } = layered;
  // Output: what the flags state, else what the file does, else the default.
  const stated = (name: 'count' | 'sort') => flags.values[name] ?? file?.values[name];
  const count = (stated('count')?.value as number | undefined) ?? (env.tty ? COUNT_AT_TERMINAL : COUNT_PIPED);
  const sort = (stated('sort')?.value as SortOrder | undefined) ?? DEFAULT_SORT;
  const sources: Record<string, Source> = { ...layered.sources, count: stated('count')?.source ?? { kind: 'terminal', tty: env.tty }, sort: stated('sort')?.source ?? { kind: 'default' } };
  req.count = count;

  const notes = layered.rulesRead.map((r) => `Read the rules text (${describeSource(r.source)}) as: ${r.understood.join('; ')}.`);
  const warnings = layered.unused.filter((u) => isExplicit(u.source)).map((u) => unusedNote(describeSource(u.source), u, typingMode));

  return {
    generation: {
      req,
      sentence: env.sentence ?? '',
      sentenceOptions: layered.sentenceOptions,
      mappingSettings: layered.mappingSettings,
    },
    typingMode,
    sort,
    count,
    sources,
    notes,
    warnings,
  };
}

/** A rules text the core refused whole, as tep says it. */
export function rulesTextRefused(r: RulesTextRefusal<Source>) {
  const where = describeSource(r.source);
  switch (r.kind) {
    case 'too-long':
      return usageError(
        `${where}: the rules text is too long to read.`,
        r.message,
        'Or leave the rules text out and set the rules with --site or --min-length, --max-length, --symbols and the like instead.',
      );
    case 'unsupported':
      return usageError(
        `${where}: ${r.unsupported.length === 1 ? 'a rule' : `${r.unsupported.length} rules`} in "${r.text}" cannot be kept.`,
        ...r.unsupported.map((u) => `Not kept: ${u}.`),
        'Change the rules text to what the site allows that this tool can make, or set the rules with --min-length, --max-length, --symbols and the like instead.',
      );
    case 'none-understood':
      return usageError(
        `${where}: no password rules found in "${r.text}".`,
        'The text should read like a sign-up form\'s rules, such as "8-20 characters, at least one number and one of !@#$%".',
        'Leave the rules text out and set the rules with --site or --min-length, --max-length, --symbols and the like instead.',
      );
  }
}
