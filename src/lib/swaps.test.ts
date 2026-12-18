// The swap manager: the catalogue's swap sets read from their notation, the
// built-in mappings and the ease rules in today's order, the user's settings
// merged over them, the one rule for a swap of the user's own, and a
// catalogue with a set of its own flowing through all of it.

import { afterEach, describe, expect, it } from 'vitest';
import { parseRule, parseRules } from '../catalog/swapRules';
import { BASE_PARTS } from '../catalog/base';
import { complete, COMPLETE_DOMAINS } from '../catalog/complete';
import { loadCatalog } from '../catalog/load';
import { useCatalog, limits } from './catalog';

import {
  activeMappings,
  builtInMappings,
  builtInSets,
  customMappingProblem,
  DEFAULT_MAPPING_SETTINGS,
  easeRules,
  endPreference,
  isBuiltInKey,
  kindLabel,
  mappingKey,
  mappingSettingsProblems,
  mappingsOf,
  rulesOf,
  swapSet,
  swapSets,
  tagSymbols,
  validateMapping,
} from './swaps';
import { spellingsOf } from './twists';

afterEach(() => useCatalog(complete()));

describe('the swap notation', () => {
  it('reads from>to, and a position after from: ^ for the word end only, !letters for not before them', () => {
    expect(parseRule('a>@')).toEqual({ from: 'a', to: '@' });
    expect(parseRule('s^>z')).toEqual({ from: 's', to: 'z', end: true });
    expect(parseRule('c!eiyhk>k')).toEqual({ from: 'c', to: 'k', notBefore: 'eiyhk' });
    expect(parseRule('e>')).toEqual({ from: 'e', to: '' });
  });

  it('takes any character but white space after the first >, so a swap to a position mark or > reads one way', () => {
    expect(parseRule('l>!')).toEqual({ from: 'l', to: '!' });
    expect(parseRule('ll>!!')).toEqual({ from: 'll', to: '!!' });
    expect(parseRule('a>!a')).toEqual({ from: 'a', to: '!a' });
    expect(parseRule('a>^')).toEqual({ from: 'a', to: '^' });
    expect(parseRule('g>>')).toEqual({ from: 'g', to: '>' });
  });

  it('refuses what is not a rule', () => {
    for (const token of ['A>b', '>x', 'a', 'a!>b', 'a^b>c', 'a!B>c', '@>a', 'a^^>b']) expect(parseRule(token), token).toBeUndefined();
    expect(() => parseRules('a>@ nope')).toThrow(/"nope" is not a swap rule/);
    expect(parseRules('  a>@\n  b>8 ')).toEqual([{ from: 'a', to: '@' }, { from: 'b', to: '8' }]);
    expect(parseRules('')).toEqual([]);
  });
});

describe('the swap sets', () => {
  it('are the catalogue\'s, in its order: the three built-in sets, the user\'s own and the swaps for typing ease', () => {
    expect(swapSets().map((s) => [s.id, s.kind, s.label])).toEqual([
      ['symbol', 'symbol', 'Symbol swaps'],
      ['digit', 'digit', 'Number swaps'],
      ['spelling', 'spelling', 'Misspellings'],
      ['custom', 'custom', 'Your mappings'],
      ['ease', 'ease', 'Deliberate swaps for typing ease'],
    ]);
    expect(builtInSets().map((s) => s.id)).toEqual(['symbol', 'digit', 'spelling']);
    expect(rulesOf('custom')).toEqual([]);
    expect(swapSet('digit').rules[0]).toEqual({ from: 'o', to: '0' });
    expect(() => swapSet('nope')).toThrow(RangeError);
    expect(kindLabel('custom')).toBe('Your mappings');
  });

  it('keep the ease rules as they were written in code, in order, with their positions', () => {
    const anywhere = 'i>y ee>ea ea>ee oo>u ou>ow z>s ck>k ph>f qu>kw ight>ite'.split(' ').map((r) => r.split('>')).map(([from, to]) => ({ from, to }));
    const atTheEnd = 's>z er>a ers>as ce>z cks>x ing>in ies>ys'.split(' ').map((r) => r.split('>')).map(([from, to]) => ({ from, to, end: true }));
    expect(easeRules()).toEqual([...anywhere, { from: 'c', to: 'k', notBefore: 'eiyhk' }, ...atTheEnd]);
    expect(easeRules()).toBe(rulesOf('ease'));
  });

  it('hold the length tags\' symbols and the closing marks, in order of preference', () => {
    expect(tagSymbols()).toEqual({ total: ['%', '$', '#'], factor: ['@'] });
    expect(endPreference()).toEqual(['.', '!', '?']);
  });
});

describe('built-in mappings', () => {
  it('has 64 distinct, valid mappings', () => {
    expect(builtInMappings()).toHaveLength(64);
    expect(new Set(builtInMappings().map(mappingKey)).size).toBe(64);
    for (const b of builtInMappings()) expect(validateMapping(b.from, b.to), mappingKey(b)).toBeUndefined();
  });

  it('lists its sets in the order they are shown, each mapping with its set\'s kind', () => {
    expect(builtInSets().flatMap((s) => mappingsOf(s.id))).toEqual(builtInMappings());
    expect(builtInSets().map((s) => s.kind)).toEqual([...new Set(builtInMappings().map((b) => b.kind))]);
    expect(builtInMappings().slice(0, 3)).toEqual([{ from: 'a', to: '@', kind: 'symbol' }, { from: 'at', to: '@', kind: 'symbol' }, { from: 'and', to: '&', kind: 'symbol' }]);
    expect(builtInMappings().at(-1)).toEqual({ from: 'i', to: 'y', kind: 'spelling' });
  });

  it('is the same array for a catalogue, so what is kept per list of swaps is kept once', () => {
    expect(builtInMappings()).toBe(builtInMappings());
  });
});

describe('validateMapping', () => {
  it('rejects unusable mappings', () => {
    expect(validateMapping('A', '4')).toMatch(/lowercase/);
    expect(validateMapping('a', 'a')).toMatch(/same/);
    expect(validateMapping('a', 'é')).toMatch(/keyboard/);
    expect(validateMapping('a', 'a b')).toMatch(/spaces/);
    expect(validateMapping('e', '')).toBeUndefined(); // dropping a letter is a valid misspelling
  });
});

describe('mapping settings', () => {
  it('turns the defaults into every built-in mapping', () => {
    expect(activeMappings(DEFAULT_MAPPING_SETTINGS)).toEqual(builtInMappings());
  });

  it('merges the settings over the sets: the built-in ones left on, in order, then the user\'s own', () => {
    const merged = activeMappings({ disabled: ['at>@', 'o>0', 'i>y'], custom: [{ from: 'cat', to: 'k@' }, { from: 'e', to: '' }] });
    expect(merged).toHaveLength(64 - 3 + 2);
    expect(merged.slice(0, 2)).toEqual([{ from: 'a', to: '@', kind: 'symbol' }, { from: 'and', to: '&', kind: 'symbol' }]);
    expect(merged.map(mappingKey)).not.toContain('o>0');
    expect(merged.slice(-3)).toEqual([{ from: 'ise', to: 'ize', kind: 'spelling' }, { from: 'cat', to: 'k@', kind: 'custom' }, { from: 'e', to: '', kind: 'custom' }]);
    // A key that is no built-in swap switches nothing off.
    expect(activeMappings({ disabled: ['nope'], custom: [] })).toEqual(builtInMappings());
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
    expect(performance.now() - start).toBeLessThan(limits().slowMs);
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
    expect(performance.now() - start).toBeLessThan(limits().slowMs);
    expect(kept).toHaveLength(20_000);
    expect(customMappingProblem({ from: 'xb', to: 'x9' }, kept)).toEqual({ kind: 'duplicate', message: 'xb>x9 is listed twice.', duplicateOf: 49 });
    // A list that shrank, or another list, is read afresh.
    expect(customMappingProblem({ from: 'xb', to: 'x9' }, kept.slice(0, 10))).toBeUndefined();
    kept.length = 10;
    expect(customMappingProblem({ from: 'xb', to: 'x9' }, kept)).toBeUndefined();
  });
});

describe('a catalogue with a swap set of its own', () => {
  const { files } = BASE_PARTS.language;
  const swaps = files.swaps as { sets: object[] };
  const messages = files.messages as { core: Record<string, string> };
  const withLeet = () =>
    loadCatalog({
      ...BASE_PARTS,
      language: {
        ...BASE_PARTS.language,
        files: {
          ...files,
          swaps: { ...swaps, sets: [...swaps.sets.slice(0, 1), { id: 'leet', kind: 'symbol', label: 'core.swaps.set.leet', one: 'core.swaps.set.leet.one', rules: 'o>() u>|_|' }, ...swaps.sets.slice(1)] },
          messages: { ...messages, core: { ...messages.core, 'swaps.set.leet': 'Leet swaps', 'swaps.set.leet.one': 'leet swap' } },
        },
      },
    }, COMPLETE_DOMAINS);

  it('flows through the manager: listed, built in, switchable, refused as a custom swap, and drawn from', () => {
    useCatalog(withLeet());
    expect(builtInSets().map((s) => s.label)).toEqual(['Symbol swaps', 'Leet swaps', 'Number swaps', 'Misspellings']);
    expect(builtInMappings()).toHaveLength(66);
    expect(builtInMappings()[12]).toEqual({ from: 'o', to: '()', kind: 'symbol' });
    expect(isBuiltInKey('u>|_|')).toBe(true);
    expect(mappingSettingsProblems({ disabled: ['o>()'], custom: [] })).toEqual([]);
    expect(activeMappings({ disabled: ['o>()'], custom: [] })).toHaveLength(65);
    expect(customMappingProblem({ from: 'o', to: '()' }, [])).toMatchObject({ kind: 'built-in' });
    expect(kindLabel('symbol')).toBe('Symbol swaps');
    expect(spellingsOf('dog', builtInMappings(), 1).map((s) => s.text)).toContain('d()g');
  });

  it('is gone when the bundled catalogue is installed again', () => {
    useCatalog(withLeet());
    expect(builtInMappings()).toHaveLength(66);
    useCatalog(complete());
    expect(builtInMappings()).toHaveLength(64);
    expect(isBuiltInKey('o>()')).toBe(false);
    expect(spellingsOf('dog', builtInMappings(), 1).map((s) => s.text)).not.toContain('d()g');
  });
});
