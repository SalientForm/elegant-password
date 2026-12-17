// How tep g prints passwords: a table at a terminal, the passwords alone
// when piped, or JSON. Every figure and every sentence comes from the shared
// core (scoreReadings, the explain lines), so the terminal says what the web
// card says. And how errors, warnings and notes read on stderr: "tep g:
// error: <what is wrong>", then the details indented. Pure, so the Fun
// page's CLI prompt shows real ones.

import type { TypingMode } from '../lib/difficulty';
import type { Outcome } from '../lib/engine';
import { easedIn, easedLine, twistLine, twistOptionsLine, typingLines } from '../lib/explain';
import { roleLabel, type Plan, type Suggestion } from '../lib/generate';
import { READING_ORDER, scoreReadings, type Band, type ScoreReadings } from '../lib/readings';
import { commas, formatNumber, plain } from '../lib/messages';
import type { SortOrder } from '../lib/pipeline';
import type { CliError } from './errors';

export type Format = 'table' | 'plain' | 'json';
export const FORMATS: readonly Format[] = ['table', 'plain', 'json'];

/** ANSI styling, or none. */
export type Paint = Record<'green' | 'yellow' | 'red' | 'dim' | 'bold', (s: string) => string>;

const wrap = (open: number, close: number) => (s: string) => `\u001b[${open}m${s}\u001b[${close}m`;
export const COLOR: Paint = { green: wrap(32, 39), yellow: wrap(33, 39), red: wrap(31, 39), dim: wrap(2, 22), bold: wrap(1, 22) };
export const PLAIN: Paint = { green: (s) => s, yellow: (s) => s, red: (s) => s, dim: (s) => s, bold: (s) => s };

/** Whether to colour a stream: a terminal, NO_COLOR unset, --no-color not given. */
export const useColor = (isTTY: boolean, env: Record<string, string | undefined>, flag: boolean) => isTTY && flag && !env.NO_COLOR;

const byBand = (p: Paint, band: Band | null) => (band === 'high' ? p.green : band === 'mid' ? p.yellow : band === 'low' ? p.red : p.dim);

export function badges(r: ScoreReadings, p: Paint): string {
  return READING_ORDER.map((key) => byBand(p, r[key].band)(`${r[key].label} ${r[key].value}`)).join('  ');
}

/** Which config file the settings came from, or why none did. */
export interface Config {
  /** The file as named (-c, or ./tep.yml); null when none was read. */
  file: string | null;
  /** Its absolute path; null when none was read. */
  path: string | null;
  /** Why none was read: "--no-config", or no ./tep.yml in the directory; null when one was. */
  why: string | null;
}

/** The one line that says where the settings came from. */
export const configLine = (c: Config) => (c.file ? plain('cli.output.config', { file: c.file, path: c.path ?? '' }) : plain('cli.output.noConfig', { why: c.why ?? '' }));

export interface Shown {
  outcome: Extract<Outcome, { ok: true }>;
  config: Config;
  /** The suggestions as shown: rescored for the typing mode and ordered. */
  suggestions: Suggestion[];
  typingMode: TypingMode;
  sort: SortOrder;
  /** The strength target, so a password below it is marked. */
  targetBits: number;
  /** Warnings for stderr, also put in the JSON. */
  warnings: string[];
}

/** The plan's exact strength and where it comes from (made-up sentences only). */
export function planLines(plan: Plan): string[] {
  // Bits to one decimal place throughout, as the table shows them.
  const parts = commas(plan.breakdown.map((b) => plain('cli.output.planPart', { label: b.label, bits: b.bits.toFixed(1), pool: formatNumber(b.poolSize) })));
  return [
    plain(plan.meetsTarget ? 'cli.output.planMeets' : 'cli.output.planShort', { bits: plan.bits.toFixed(1) }),
    `  ${plan.lengthPenaltyBits > 0.05 ? plain('cli.output.planFromLess', { parts, less: plan.lengthPenaltyBits.toFixed(1) }) : plain('cli.output.planFrom', { parts })}`,
  ];
}

/** The "Why?" of one password, as lines. */
export function explainLines(s: Suggestion): string[] {
  const words = s.words.map((w) => {
    const role = roleLabel(w);
    return plain(w.text === w.original ? 'cli.explain.word' : 'cli.explain.wordFor', { text: w.text, original: w.original, role });
  });
  const out = [plain('cli.explain.words', { words: commas(words) })];
  for (const step of s.steps) out.push(plain('cli.explain.step', { step }));
  for (const t of s.twists) out.push(plain('cli.explain.swap', { swap: twistLine(t) }));
  const options = twistOptionsLine(s);
  if (options) out.push(options);
  for (const e of easedIn(s.password, s.hint)) out.push(plain('cli.explain.eased', { swap: easedLine(e) }));
  out.push(plain('cli.explain.typing'), ...typingLines(s).map((l) => `  ${l}`));
  out.push(plain('cli.explain.rules'), ...s.checks.map((c) => `  ${plain(c.met ? 'cli.explain.met' : 'cli.explain.notMet', { rule: c.rule, how: c.how })}`));
  return out;
}

export function renderTable(shown: Shown, p: Paint, explain: boolean): string {
  const { suggestions, outcome } = shown;
  const width = Math.max(...suggestions.map((s) => [...s.password].length));
  const index = String(suggestions.length).length;
  const lines: string[] = [p.dim(configLine(shown.config))];
  if (explain && outcome.plan) lines.push(...planLines(outcome.plan).map((l) => p.dim(l)), '');
  suggestions.forEach((s, i) => {
    const n = String(i + 1).padStart(index);
    // The bits are this session's figure, counted from the password and its hint for every sentence (an attacker who knows tep and the swaps in force), not a score: dim, after the badges, and marked when below the target.
    const bits = s.bits < shown.targetBits ? p.yellow(plain('cli.output.bitsBelow', { bits: s.bits.toFixed(1), target: shown.targetBits })) : p.dim(plain('cli.output.bits', { bits: s.bits.toFixed(1) }));
    lines.push(`${p.dim(n)}  ${p.bold(s.password)}${' '.repeat(width - [...s.password].length)}   ${badges(scoreReadings(s), p)}  ${bits}`);
    const pad = ' '.repeat(index + 2);
    lines.push(`${pad}${p.dim(plain('cli.output.hint', { hint: s.hint }))}`);
    if (explain) {
      lines.push(...explainLines(s).map((l) => `${pad}${l}`));
      if (i < suggestions.length - 1) lines.push('');
    }
  });
  return `${lines.join('\n')}\n`;
}

export function renderJson(shown: Shown, explain: boolean): string {
  const { outcome } = shown;
  return `${JSON.stringify(
    {
      mode: outcome.source === 'own' ? 'sentence' : 'generated', // tep's documented values, from before the one engine
      typingMode: shown.typingMode,
      separators: outcome.separators,
      sort: shown.sort,
      config: shown.config,
      warnings: shown.warnings,
      ...(explain && outcome.plan ? { plan: { bits: outcome.plan.bits, meetsTarget: outcome.plan.meetsTarget, breakdown: outcome.plan.breakdown } } : {}),
      suggestions: shown.suggestions.map((s) => {
        const r = scoreReadings(s);
        return {
          password: s.password,
          hint: s.hint,
          separator: s.separator,
          strength: s.strength,
          raw: s.raw,
          bits: s.bits,
          belowTarget: s.bits < shown.targetBits,
          difficulty: s.difficulty.score,
          difficultyLabel: s.difficulty.label,
          memorability: s.memorability,
          readings: { strength: r.strength.text, raw: r.raw.text, difficulty: r.difficulty.text, memorability: r.memorability.text },
          ...(explain ? { explain: explainLines(s) } : {}),
        };
      }),
    },
    null,
    2,
  )}\n`;
}

export function render(format: Format, shown: Shown, p: Paint, explain: boolean): string {
  if (format === 'json') return renderJson(shown, explain);
  if (format === 'plain') return `${shown.suggestions.map((s) => s.password).join('\n')}\n`;
  return renderTable(shown, p, explain);
}

/** An error as main prints it, under the command's name. */
export const renderError = (name: string, e: CliError, p: Paint) => `${p.red(plain('cli.notice.error', { name }))} ${e.title}\n${e.details.map((d) => (d ? `  ${d}\n` : '\n')).join('')}`;

/** A warning or a note as tep g prints it on stderr: the first line after the label, the rest indented. */
export function renderNotice(name: string, kind: 'warning' | 'note', lines: readonly string[], p: Paint): string {
  const [first, ...rest] = lines;
  return `${(kind === 'warning' ? p.yellow : p.dim)(plain(`cli.notice.${kind}`, { name }))} ${first}\n${rest.map((l) => `  ${l}\n`).join('')}`;
}
