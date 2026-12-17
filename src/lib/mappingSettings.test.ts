import { describe, expect, it } from 'vitest';
import { activeMappings, customMappingProblem, DEFAULT_MAPPING_SETTINGS, isBuiltInKey, mappingSettingsProblems } from './mappingSettings';
import { SLOW_MS } from './pipeline';
import { BUILT_IN_MAPPINGS } from './twists';

describe('mapping settings', () => {
  it('turns the defaults into every built-in mapping', () => {
    expect(activeMappings(DEFAULT_MAPPING_SETTINGS)).toEqual(BUILT_IN_MAPPINGS);
  });

  it('knows the built-in keys', () => {
    expect(isBuiltInKey('a>@')).toBe(true);
    expect(isBuiltInKey('a>#')).toBe(false);
  });

  it('finds every unusable entry, with where it is', () => {
    expect(
      mappingSettingsProblems({
        disabled: ['a>@', 'nope'],
        custom: [
          { from: 'cat', to: 'k@' },
          { from: 'Cat', to: 'k' },
          { from: 'cat', to: 'k@' },
        ],
      }),
    ).toEqual([
      { path: ['disabled', 1], message: '"nope" is not a built-in swap. Built-in swaps are written "from>to", such as "a>@" or "ph>f".' },
      { path: ['custom', 1], message: 'Cat>k: Replace: 1-8 lowercase letters.' },
      { path: ['custom', 2], message: 'cat>k@ is listed twice.', duplicateOf: 0 },
    ]);
    expect(mappingSettingsProblems(DEFAULT_MAPPING_SETTINGS)).toEqual([]);
  });

  it('reads a list of any length in one pass: 30,000 custom swaps once took 11 s on a page load', () => {
    // Distinct swaps ("ba>x", "ca>x", ...), every hundredth one listed again, and some a built-in or not a swap at all.
    const letters = (n: number) => { let t = ''; do { t += String.fromCharCode(97 + (n % 26)); n = Math.floor(n / 26); } while (n > 0); return t; };
    const custom = Array.from({ length: 30_000 }, (_, i) => (i % 100 === 99 ? { from: letters(i - 50), to: 'x9' } : i % 1000 === 7 ? { from: 'a', to: '@' } : i % 1000 === 8 ? { from: 'A', to: '1' } : { from: letters(i), to: 'x9' }));
    const start = performance.now();
    const problems = mappingSettingsProblems({ disabled: [], custom });
    expect(performance.now() - start).toBeLessThan(SLOW_MS);
    // The same problems as asking customMappingProblem of each entry against those before it, as the panel does.
    const naive = (list: typeof custom) => list.flatMap((m, i) => { const p = customMappingProblem(m, list.slice(0, i)); return p ? [{ i, ...p }] : []; });
    const head = custom.slice(0, 3000);
    expect(mappingSettingsProblems({ disabled: [], custom: head }).map((p) => [p.path[1], p.duplicateOf])).toEqual(naive(head).map((p) => [p.i, p.duplicateOf]));
    expect(problems.filter((p) => p.duplicateOf !== undefined)).toHaveLength(300);
    expect(problems.find((p) => p.path[1] === 99)).toEqual({ path: ['custom', 99], message: 'xb>x9 is listed twice.', duplicateOf: 49 });
  });
});

describe('customMappingProblem', () => {
  it('is the one rule for a custom swap: valid, not a built-in, not listed already', () => {
    expect(customMappingProblem({ from: 'cat', to: 'k@' }, [])).toBeUndefined();
    expect(customMappingProblem({ from: 'Cat', to: 'k@' }, [])).toMatchObject({ kind: 'invalid', message: 'Replace: 1-8 lowercase letters.' });
    expect(customMappingProblem({ from: 'ph', to: 'f' }, [])).toEqual({ kind: 'built-in', message: 'ph>f is a built-in swap already, so it needs no custom entry.' });
    expect(customMappingProblem({ from: 'cat', to: 'k@' }, [{ from: 'dog', to: 'd0g' }, { from: 'cat', to: 'k@' }])).toEqual({ kind: 'duplicate', message: 'cat>k@ is listed twice.', duplicateOf: 1 });
  });

  it('checks each of a list of any length against those kept before it in one pass, as the stored settings are read on load', () => {
    const letters = (n: number) => { let t = ''; do { t += String.fromCharCode(97 + (n % 26)); n = Math.floor(n / 26); } while (n > 0); return t; };
    const kept: { from: string; to: string }[] = [];
    const start = performance.now();
    for (let i = 0; i < 30_000; i++) {
      const m = { from: letters(i % 20_000), to: 'x9' }; // the last 10,000 are listed again
      if (!customMappingProblem(m, kept)) kept.push(m);
    }
    expect(performance.now() - start).toBeLessThan(SLOW_MS);
    expect(kept).toHaveLength(20_000);
    expect(customMappingProblem({ from: 'xb', to: 'x9' }, kept)).toEqual({ kind: 'duplicate', message: 'xb>x9 is listed twice.', duplicateOf: 49 });
    // A list that shrank, or another list, is read afresh.
    expect(customMappingProblem({ from: 'xb', to: 'x9' }, kept.slice(0, 10))).toBeUndefined();
    kept.length = 10;
    expect(customMappingProblem({ from: 'xb', to: 'x9' }, kept)).toBeUndefined();
  });
});
