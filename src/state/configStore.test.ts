import { describe, expect, it } from 'vitest';
import { typingModeIds } from '../lib/difficulty';
import { defaultSentenceOptions } from '../lib/fromSentence';
import { defaultRequirements } from '../lib/generate';
import { DEFAULT_MAPPING_SETTINGS } from '../lib/swaps';
import { withProfile } from '../lib/modeProfiles';
import { sitePresets } from '../lib/sitePresets';
import { CONFIG_KEY, configOf, COUNT_KEY, EARLIER_KEYS, entryConfig, loadSettings, readConfig, readCount, saveSettings, MAPPINGS_KEY, REQUIREMENTS_KEY, SENTENCE_OPTIONS_KEY, TYPING_MODE_KEY, type StoredSettings } from './configStore';
import { parseSelected } from './selectedStore';
import { memoryStore, type KeyValueStore } from './storage';

const DEFAULTS: StoredSettings = { req: defaultRequirements(), sentenceOptions: defaultSentenceOptions(), mappingSettings: DEFAULT_MAPPING_SETTINGS, typingMode: 'ten-finger' };

/** The settings, saved and loaded again. */
function roundTrip(s: StoredSettings) {
  const store = memoryStore();
  expect(saveSettings(store, s)).toBe(true);
  return loadSettings(store);
}

describe('the configuration store', () => {
  it('keeps every typing mode and site preset through a save and a load, a changed option and the count included', () => {
    for (const mode of typingModeIds()) {
      for (const site of sitePresets()) {
        const req = { ...withProfile({ ...defaultRequirements(), ...site.rules }, mode).req, count: 7 };
        const s: StoredSettings = { ...DEFAULTS, req, typingMode: mode };
        expect(roundTrip(s), `${mode}, ${site.label}`).toEqual({ ...s, reset: [] });
      }
    }
    const changed: StoredSettings = {
      req: { ...defaultRequirements(), twists: 3, comfort: 'strict', glue: true },
      sentenceOptions: { ...defaultSentenceOptions(), targetLength: 16, shrink: 'none' },
      mappingSettings: { disabled: ['a>@'], custom: [{ from: 'cat', to: 'k@' }] },
      typingMode: 'one-handed',
    };
    expect(roundTrip(changed)).toEqual({ ...changed, reset: [] }); // the options are not the mode's, and stay so
  });

  it('writes the options as values and the rules in full, with no site, as the config format names them', () => {
    const config = configOf(DEFAULTS);
    expect(config).toMatchObject({ version: 2, 'app-mode': 'sentences', 'typing-mode': 'ten-finger' });
    expect(config).not.toHaveProperty('site');
    expect(config.options).not.toBe('preset');
    expect(Object.keys(config.rules!)).toEqual(['min-length', 'max-length', 'min-uppercase', 'min-lowercase', 'min-digits', 'min-symbols', 'symbols', 'spaces']);
    expect(config.options).toMatchObject({ strength: 'everyday', swaps: defaultRequirements().twists, separator: 'auto' });
    expect(config.sentence).toMatchObject({ shrink: 'vowels', 'target-length': 'none' });
    expect(config).not.toHaveProperty('swaps'); // none switched off or added
  });

  it('keeps the count under its own key, and falls back to the default for one out of range', () => {
    const store = memoryStore();
    saveSettings(store, { ...DEFAULTS, req: { ...defaultRequirements(), count: 12 } });
    expect(JSON.parse(store.getItem(COUNT_KEY)!)).toBe(12);
    expect(JSON.parse(store.getItem(CONFIG_KEY)!)).not.toHaveProperty('count');
    expect(readCount(0)).toBe(defaultRequirements().count);
    expect(readCount(99)).toBe(defaultRequirements().count);
    expect(readCount(2.5)).toBe(defaultRequirements().count);
    expect(readCount('3')).toBe(defaultRequirements().count);
  });

  it('leaves out a value that fails the check, names the field reset, and keeps the rest', () => {
    const config = configOf({ ...DEFAULTS, req: { ...defaultRequirements(), twists: 3, maxLength: 20 } });
    const loaded = readConfig({ ...config, rules: { ...config.rules, 'min-length': 'long' }, options: { ...(config.options as object), bogus: 1 }, extra: true });
    expect(loaded.req).toEqual({ ...defaultRequirements(), twists: 3, maxLength: 20 });
    expect(loaded.reset).toEqual(['minLength']);
  });

  it('repairs a contradiction as the requirements always were, resetting as few fields as will do', () => {
    const config = configOf({ ...DEFAULTS, req: { ...defaultRequirements(), minLength: 30, maxLength: 20, twists: 3 } });
    const loaded = readConfig(config);
    expect(loaded.req).toEqual({ ...defaultRequirements(), maxLength: 20, twists: 3 });
    expect(loaded.reset).toEqual(['minLength']);
  });

  it('writes the symbols the tool uses and nothing else the field held, so what is saved passes the check on the next load', () => {
    for (const typed of ['!@ aé', '!@!', '!@a', ' ! @ ']) {
      const s: StoredSettings = { ...DEFAULTS, req: { ...defaultRequirements(), allowedSymbols: typed } };
      expect(configOf(s).rules, typed).toMatchObject({ symbols: '!@' });
      expect(roundTrip(s), typed).toEqual({ ...s, req: { ...s.req, allowedSymbols: '!@' }, reset: [] });
    }
  });

  it('reads symbols saved as the field held them (a space, a letter, a symbol twice) as the symbols in it, not as the default list', () => {
    const config = configOf(DEFAULTS);
    for (const typed of ['!@ aé', '!@!', '!@a']) {
      const loaded = readConfig({ ...config, rules: { ...config.rules, symbols: typed } });
      expect(loaded.req, typed).toEqual({ ...defaultRequirements(), allowedSymbols: '!@' });
      expect(loaded.reset, typed).toEqual([]);
    }
    // Symbols that are not text are still left out, and named.
    expect(readConfig({ ...config, rules: { ...config.rules, symbols: 5 } })).toMatchObject({ req: defaultRequirements(), reset: ['allowedSymbols'] });
  });

  it('takes the defaults for anything that is not a configuration this release wrote', () => {
    for (const raw of [undefined, null, 'x', [], { version: 9 }, { rules: {} }]) expect(readConfig(raw)).toEqual({ ...DEFAULTS, reset: [] });
  });
});

describe('settings saved under the earlier keys', () => {
  function earlier(): KeyValueStore {
    const store = memoryStore();
    // Saved before version 2 of the requirements: ";" was the default separator and loads as Automatic.
    store.setItem(REQUIREMENTS_KEY, JSON.stringify({ ...defaultRequirements(), separator: ';', twists: 3, count: 9 }));
    store.setItem(SENTENCE_OPTIONS_KEY, JSON.stringify({ ...defaultSentenceOptions(), targetLength: 18 }));
    store.setItem(TYPING_MODE_KEY, JSON.stringify('two-finger'));
    store.setItem(MAPPINGS_KEY, JSON.stringify({ disabled: ['a>@'], custom: [] }));
    return store;
  }

  it('are read once with their repairs, written as the configuration, and removed', () => {
    const store = earlier();
    const loaded = loadSettings(store);
    const expected = {
      req: { ...defaultRequirements(), separator: 'auto', twists: 3, count: 9 },
      sentenceOptions: { ...defaultSentenceOptions(), targetLength: 18 },
      mappingSettings: { disabled: ['a>@'], custom: [] },
      typingMode: 'two-finger',
      reset: [],
    };
    expect(loaded).toEqual(expected);
    for (const key of EARLIER_KEYS) expect(store.getItem(key)).toBeNull();
    expect(JSON.parse(store.getItem(CONFIG_KEY)!)).toMatchObject({ 'typing-mode': 'two-finger', options: { swaps: 3 }, sentence: { 'target-length': 18 }, swaps: { off: ['a>@'] } });
    expect(loadSettings(store)).toEqual(expected); // and read back from the configuration
  });

  it('stay where they are when the configuration cannot be written', () => {
    const store = earlier();
    const full: KeyValueStore = { ...store, getItem: (k) => store.getItem(k), removeItem: (k) => store.removeItem(k), setItem: () => { throw new DOMException('full', 'QuotaExceededError'); } };
    expect(loadSettings(full).req.twists).toBe(3);
    for (const key of EARLIER_KEYS) expect(store.getItem(key)).not.toBeNull();
  });

  it('are ignored once a configuration is saved', () => {
    const store = earlier();
    saveSettings(store, DEFAULTS);
    expect(loadSettings(store)).toEqual({ ...DEFAULTS, reset: [] });
  });
});

describe('a My list entry\'s configuration', () => {
  it('is kept when it passes the check, and left out, keeping the password and hint, when it does not', () => {
    const config = configOf(DEFAULTS);
    expect(entryConfig(config)).toEqual(config);
    expect(entryConfig({ version: 1, mode: 'one-handed' })).toEqual({ version: 2, 'typing-mode': 'one-handed' });
    expect(entryConfig(undefined)).toBeUndefined();
    // Saved by a release that wrote the symbols field as typed: the entry keeps its configuration, with the symbols it used.
    expect(entryConfig({ ...config, rules: { ...config.rules, symbols: '!@ a!' } })).toEqual({ ...config, rules: { ...config.rules, symbols: '!@' } });
    const list = parseSelected([
      { password: 'a;b;c', hint: 'a b c', config },
      { password: 'd;e;f', hint: 'd e f', config: { version: 2, rules: { 'max-length': 'huge' } } },
      { password: 'g;h;i', hint: 'g h i' },
    ]);
    expect(list).toEqual([
      { password: 'a;b;c', hint: 'a b c', config },
      { password: 'd;e;f', hint: 'd e f' },
      { password: 'g;h;i', hint: 'g h i' },
    ]);
  });
});
