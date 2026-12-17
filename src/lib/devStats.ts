import snapshot from './devStats.json';
import { commas, formatNumber, plain } from './messages';
import { capitalise } from './text';

/** How the app was built, snapshotted by `pnpm stats` (scripts/devStats.mjs). */
export type DevStats = typeof snapshot;
export const DEV_STATS: DevStats = snapshot;

export interface Stat {
  label: string;
  value: string;
  detail: string;
}

/**
 * Claude API list prices in USD per million tokens, from
 * https://platform.claude.com/docs/en/about-claude/pricing (checked 2026-10-15).
 * Both models bill their whole 1M context at these rates; no batch or regional discount is assumed.
 */
export const PRICES_AS_OF = '2026-10-15';
export const PRICES: Record<string, { input: number; write5m: number; write1h: number; read: number; output: number }> = {
  'claude-fable-5-1': { input: 10, write5m: 12.5, write1h: 20, read: 0.25, output: 50 },
  'claude-opus-5-5': { input: 4, write5m: 5, write1h: 8, read: 0.2, output: 20 },
};

type ModelUsage = DevStats['models'][number];

/** What one model's recorded usage would have cost over the API, by kind of token; null for a model without a known price. */
export function apiCost(m: ModelUsage): { input: number; writes: number; reads: number; output: number; total: number } | null {
  const p = PRICES[m.model];
  if (!p) return null;
  const mtok = (n: number, price: number) => (n / 1e6) * price;
  const input = mtok(m.input, p.input);
  const writes = mtok(m.cacheWrite - m.cacheWrite1h, p.write5m) + mtok(m.cacheWrite1h, p.write1h);
  const reads = mtok(m.cacheRead, p.read);
  const output = mtok(m.output, p.output);
  return { input, writes, reads, output, total: input + writes + reads + output };
}

/** `$212`, or `$0.42` under ten dollars. */
export function dollars(x: number): string {
  return plain('core.devStats.dollars', { amount: x >= 10 ? formatNumber(Math.round(x)) : x.toFixed(2) });
}

/** `claude-opus-5-5` -> `Claude Opus 5.5`: words capitalised, the trailing numbers joined as a version, a dated snapshot suffix dropped. */
export function modelName(id: string): string {
  const parts = id.split('-');
  if (/^\d{8}$/.test(parts[parts.length - 1]!)) parts.pop();
  const version = [];
  while (parts.length > 1 && /^\d+$/.test(parts[parts.length - 1]!)) version.unshift(parts.pop()!);
  const name = parts.map(capitalise).join(' ');
  return version.length ? `${name} ${version.join('.')}` : name;
}

/** 237_512_000 -> `238M`, 9_500 -> `9.5K`: one decimal below 100 of a unit, none above. */
export function compact(n: number): string {
  const units: [number, string][] = [
    [1e9, 'core.devStats.compact.billion'],
    [1e6, 'core.devStats.compact.million'],
    [1e3, 'core.devStats.compact.thousand'],
  ];
  for (const [size, unit] of units) {
    if (n >= size) {
      const v = n / size;
      return plain(unit, { n: String(v >= 100 ? Math.round(v) : Math.round(v * 10) / 10) });
    }
  }
  return String(n);
}

/** 1266 -> `21 h 6 min`; under an hour, minutes only. */
export function duration(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes - h * 60);
  return h ? plain('core.devStats.duration.hours', { hours: h, minutes: m }) : plain('core.devStats.duration.minutes', { minutes: m });
}

const total = (m: ModelUsage) => m.input + m.cacheWrite + m.cacheRead + m.output;

/** The figures the Fun page shows, in order. */
export function devStatList(s: DevStats = DEV_STATS): Stat[] {
  const sum = (key: 'input' | 'cacheWrite' | 'cacheRead' | 'output') => s.models.reduce((t, m) => t + m[key], 0);
  const tokens = s.models.reduce((t, m) => t + total(m), 0);
  const calls = s.models.reduce((t, m) => t + m.calls, 0);
  const wallMinutes = (Date.parse(s.lastCommit) - Date.parse(s.firstPrompt)) / 60_000;
  return [
    {
      label: plain('core.devStats.tokens.label'),
      value: compact(tokens),
      detail: plain('core.devStats.tokens.detail', {
        output: compact(sum('output')),
        cacheRead: compact(sum('cacheRead')),
        cacheWrite: compact(sum('cacheWrite')),
        input: compact(sum('input')),
        calls,
      }),
    },
    {
      label: plain('core.devStats.models.label', { count: s.models.length }),
      value: commas(s.models.map((m) => modelName(m.model))),
      detail: s.models
        .map((m) => plain('core.devStats.models.one', { model: modelName(m.model), share: Math.round((100 * total(m)) / tokens), calls: m.calls }))
        .join(plain('core.devStats.models.separator')),
    },
    costStat(s),
    {
      label: plain('core.devStats.lines.label'),
      value: formatNumber(s.lines.app + s.lines.tests),
      detail: plain('core.devStats.lines.detail', { app: s.lines.app, tests: s.lines.tests, files: s.lines.files }),
    },
    {
      label: plain('core.devStats.time.label'),
      value: duration(wallMinutes),
      detail: plain('core.devStats.time.detail', { active: duration(s.activeMinutes) }),
    },
    { label: plain('core.devStats.commits.label'), value: formatNumber(s.commits), detail: plain('core.devStats.commits.detail') },
    { label: plain('core.devStats.tests.label'), value: formatNumber(s.tests), detail: plain('core.devStats.tests.detail') },
    {
      label: plain('core.devStats.prompts.label'),
      value: formatNumber(s.prompts),
      detail: plain('core.devStats.prompts.detail', { toolCalls: s.toolCalls, sessions: s.sessions, subagents: s.subagents }),
    },
  ];
}

/** The estimated API bill: each model's tokens at its list prices, split by model and by kind of token. */
function costStat(s: DevStats): Stat {
  const costs = s.models.map((m) => ({ m, c: apiCost(m) }));
  const priced = costs.filter((x): x is { m: ModelUsage; c: NonNullable<ReturnType<typeof apiCost>> } => x.c !== null);
  const sum = (key: 'input' | 'writes' | 'reads' | 'output') => priced.reduce((t, x) => t + x.c[key], 0);
  const unpriced = costs.filter((x) => !x.c).map((x) => modelName(x.m.model));
  const detail = plain('core.devStats.cost.detail', {
    models: commas(priced.map((x) => plain('core.devStats.cost.model', { model: modelName(x.m.model), cost: dollars(x.c.total) }))),
    output: dollars(sum('output')),
    writes: dollars(sum('writes')),
    reads: dollars(sum('reads')),
    input: dollars(sum('input')),
    asOf: PRICES_AS_OF,
  });
  return {
    label: plain('core.devStats.cost.label'),
    value: dollars(priced.reduce((t, x) => t + x.c.total, 0)),
    detail: unpriced.length ? plain('core.devStats.cost.unpriced', { detail, models: commas(unpriced) }) : detail,
  };
}
