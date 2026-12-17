import { describe, expect, it } from 'vitest';
import { loadSelected, parseSelected, saveSelected, withEntry, withoutEntry } from './selectedStore';
import { MAX_STORED_HINT, memoryStore } from './storage';
import { MAX_LENGTH } from '../lib/validation';

const entry = (password: string, hint = 'a hint') => ({ password, hint });

describe('selected passwords', () => {
  it('adds one at a time, never the same password twice, and removes by password', () => {
    let list = withEntry([], entry('one'));
    list = withEntry(list, entry('two'));
    list = withEntry(list, entry('one', 'different hint'));
    expect(list.map((e) => e.password)).toEqual(['one', 'two']);
    expect(list[0]!.hint).toBe('a hint');
    list = withoutEntry(list, 'one');
    expect(list.map((e) => e.password)).toEqual(['two']);
  });

  it('stores only the password and hint', () => {
    const store = memoryStore();
    saveSelected(store, [entry('p1', 'h1')]);
    expect(JSON.parse(store.getItem('elegant-passwords:selected:v1')!)).toEqual([{ password: 'p1', hint: 'h1' }]);
    expect(loadSelected(store)).toEqual([entry('p1', 'h1')]);
    expect(loadSelected(undefined)).toEqual([]);
  });

  it('drops an entry whose password or hint is longer than the app ever makes: each entry is scored on every load, and such text could hold every tab for good', () => {
    const password = 'a'.repeat(MAX_LENGTH);
    const hint = 'h'.repeat(MAX_STORED_HINT);
    expect(parseSelected([{ password, hint }, { password: `${password}a`, hint: '' }, { password: 'p', hint: `${hint}h` }, { password: 'q', hint: '' }])).toEqual([
      { password, hint },
      { password: 'q', hint: '' },
    ]);
  });

  it('drops malformed entries and repeats', () => {
    expect(parseSelected('x')).toEqual([]);
    expect(parseSelected([{ password: '', hint: 'h' }, { password: 'p', hint: 3 }, { password: 'p', hint: 'h', addedAt: 'bad' }, { password: 'p', hint: 'again' }, null])).toEqual([
      { password: 'p', hint: 'h' },
    ]);
  });
});
