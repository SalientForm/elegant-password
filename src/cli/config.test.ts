import {lstatSync, mkdirSync, readdirSync, readFileSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DEFAULT_REQUIREMENTS } from '../lib/generate';
import { MAX_CONFIG_BYTES } from '../lib/config/json';
import { layerOf, loadConfig, parseConfig, readConfigFile, writeAtomic, type WriteFs } from './config';
import { emptyModel, serializeConfig, type ConfigModel } from './fields';
import { CliError, EXIT } from './errors';
import { resolve } from './resolve';
import { flagsLayer, scratch } from './testing';

/** The error a config text raises: its title and detail lines. */
function problems(text: string, file = 'tep.yml') {
  try {
    parseConfig(text, file);
  } catch (e) {
    expect(e).toBeInstanceOf(CliError);
    expect((e as CliError).exitCode).toBe(EXIT.config);
    return { title: (e as CliError).title, details: (e as CliError).details };
  }
  throw new Error('expected the config to be refused');
}

/** Only the problem lines, not the quoted file lines. */
const messages = (text: string) => problems(text).details.filter((d) => !d.startsWith('    '));

describe('parseConfig: what a valid file says', () => {
  const text = `# a comment
version: 1
mode: two-finger
site: short-max-16
rules:
  max-length: 14
  symbols: "!@#"
options:
  swaps: 3
  separator: space
sentence:
  shrink: ends
swaps:
  off: [a>@]
  custom:
    - { from: cat, to: k@ }
output:
  count: 2
  sort: strength
`;

  it('reads every section into the engine\'s terms, with the line each key is on', () => {
    const { model, lines } = parseConfig(text, 'tep.yml');
    expect(model).toEqual({
      typingMode: 'two-finger',
      site: 'short-max-16',
      rules: { 'max-length': 14, symbols: '!@#' },
      options: { swaps: 3, separator: ' ' },
      sentence: { shrink: 'ends' },
      swaps: { disabled: ['a>@'], custom: [{ from: 'cat', to: 'k@' }] },
      output: { count: 2, sort: 'strength' },
    });
    expect(lines).toMatchObject({ mode: 3, site: 4, 'rules.max-length': 6, 'rules.symbols': 7, 'options.swaps': 9, 'options.separator': 10, 'sentence.shrink': 12, swaps: 13, 'output.count': 18 });
  });

  it('becomes a layer whose sources are the file and line', () => {
    const layer = layerOf(parseConfig(text, 'bank.yml'));
    expect(layer.values['max-length']).toEqual({ value: 14, source: { kind: 'file', file: 'bank.yml', line: 6, key: 'rules.max-length' } });
    expect(layer.mode).toEqual({ value: 'two-finger', source: { kind: 'file', file: 'bank.yml', line: 3, key: 'mode' } });
    expect(layer.site?.source).toEqual({ kind: 'file', file: 'bank.yml', line: 4, key: 'site' });
    const r = resolve(layer, flagsLayer({}), { tty: true });
    expect(r.generation.req).toMatchObject({ minLength: 8, maxLength: 14, allowedSymbols: '!@#', twists: 3, separator: ' ' });
    expect(r.generation.mappingSettings).toEqual({ disabled: ['a>@'], custom: [{ from: 'cat', to: 'k@' }] });
    expect(r.generation.req.count).toBe(2);
  });

  it('reads version 2 the same, the typing mode\'s source naming its key as the file has it', () => {
    const v2 = text.replace('version: 1\nmode: two-finger\n', 'version: 2\napp-mode: sentences\ntyping-mode: two-finger\n');
    const { model, lines } = parseConfig(v2, 'bank.yml');
    expect(model).toEqual({ ...parseConfig(text, 'bank.yml').model, appMode: 'sentences' });
    expect(lines).toMatchObject({ 'app-mode': 3, 'typing-mode': 4, site: 5 });
    expect(layerOf({ model, lines, file: 'bank.yml' }).mode).toEqual({ value: 'two-finger', source: { kind: 'file', file: 'bank.yml', line: 4, key: 'typing-mode' } });
  });

  it('takes options: preset, or no options at all, as the mode\'s preset', () => {
    expect(parseConfig('version: 1\noptions: preset\n', 'x').model.options).toBe('preset');
    expect(parseConfig('version: 1\n', 'x').model).toEqual(emptyModel());
  });

  it('accepts a mode by its alias and empty sections', () => {
    const { model } = parseConfig('version: 1\nmode: minimal-quick\nrules:\nsentence:\n', 'x');
    expect(model.typingMode).toBe('quick');
    expect(model.rules).toEqual({});
  });
});

describe('parseConfig: every way a file can be wrong, each with its line', () => {
  it('YAML that does not parse, with the line quoted', () => {
    const p = problems('version: 1\nrules: [1, 2\n');
    expect(p.title).toBe('tep.yml is not a valid tep config (1 problem):');
    expect(p.details[0]).toMatch(/^tep\.yml:\d+: /);
  });

  it('a key twice in one section', () => {
    expect(messages('version: 1\nmode: quick\nmode: two-finger\n')).toEqual(['tep.yml:3: a key appears twice in the same section; keep one']);
  });

  it('unquoted symbols read as a YAML tag, which would silently mean none: refused, with how to quote them', () => {
    const [m] = messages('version: 1\nrules:\n  symbols: !@#$\n');
    expect(m).toMatch(/^tep\.yml:3: Unresolved tag: !@#\$: a value starting with "!" is read as a YAML tag, not as text\. Symbols such as/);
    expect(m).toContain('symbols: "!@#$%"');
  });

  it('a separator of "#" unquoted, which YAML reads as a comment', () => {
    expect(messages('version: 1\noptions:\n  separator: #\n')[0]).toMatch(/^tep\.yml:3: options\.separator must be auto, space, none, or one symbol such as ";"; found null\. A "#" after a space starts a comment in YAML/);
  });

  it('an alias to nothing: a config error naming its line, not a crash in the YAML reader', () => {
    const [m] = messages('version: 1\nrules: *missing\n');
    expect(m).toMatch(/^tep\.yml:2: "\*missing" is a YAML alias, and aliases are not supported in a tep config\. Write the value itself\./);
  });

  it('a pair with no key or no value, a set, an ordered map: each a config error naming its line, not a crash in the reader or passwords from an empty section', () => {
    const cases: [text: string, line: number, said: RegExp][] = [
      ['version: 2\n- a\n', 2, /^Implicit keys need to be on a single line$/],
      ['version: 2\noptions:\n  separator: ?\n', 3, /^Nested mappings are not allowed in compact mappings\. Symbols such as .* as in separator: ";"\.$/],
      ['? a\n', 1, /^unknown key "a" in the top level\. Did you mean app-mode\?/],
      ['version: 2\nrules: {max-length}\n', 2, /^rules\.max-length must be a whole number from 1 to 128; found null\.$/],
      ['version: 2\nrules: !!set {a, b}\n', 2, /^Unresolved tag: tag:yaml\.org,2002:set: a value starting with "!" is read as a YAML tag, not as text\./],
      ['version: 2\nswaps:\n  off: [a>@, ? ]\n', 3, /^swaps\.off entry 2 must be a built-in swap written "from>to", such as "a>@"; found a map\.$/],
      ['version: 2\nrules: !!omap [a: 1]\n', 2, /^Unresolved tag: tag:yaml\.org,2002:omap: a value starting with "!" is read as a YAML tag, not as text\./],
      ['version: 2\n[a]: 1\n', 2, /^a key must be a name, not a list, a map or a tagged value$/],
    ];
    for (const [text, line, said] of cases) {
      const [first] = messages(text);
      expect(first, text).toMatch(new RegExp(`^tep\\.yml:${line}: `));
      expect(first!.replace(/^tep\.yml:\d+: /, ''), text).toMatch(said);
    }
  });

  it('an alias that loops back on its own anchor: both named, nothing thrown while describing them', () => {
    expect(messages('version: 1\noptions: &loop\n  separator: *loop\n')).toEqual([
      expect.stringMatching(/^tep\.yml:2: "&loop" is a YAML anchor, and anchors are not supported in a tep config\. Take it out\.$/),
      expect.stringMatching(/^tep\.yml:3: "\*loop" is a YAML alias, and aliases are not supported/),
    ]);
  });

  it('an anchor and an alias that would only repeat a value: refused too, with how to quote a symbol list', () => {
    const lines = messages('version: 1\nrules:\n  min-length: &n 12\n  max-length: *n\n');
    expect(lines).toHaveLength(2);
    expect(lines[0]).toMatch(/^tep\.yml:3: "&n" is a YAML anchor/);
    expect(lines[1]).toMatch(/^tep\.yml:4: "\*n" is a YAML alias.*put a value that has them in double quotes/);
  });

  it('an empty file', () => {
    expect(problems('').title).toBe('tep.yml is empty.');
    expect(problems('# only a comment\n').title).toBe('tep.yml is empty.');
  });

  it('a file that is not a map', () => {
    expect(messages('- 1\n- 2\n')).toEqual(['tep.yml:1: the file must be a map of keys (version: 2, typing-mode: ..., rules: ...), not a list']);
  });

  it('no version, a newer version, a wrong version', () => {
    expect(messages('typing-mode: quick\n')).toEqual(['tep.yml:1: the file has no version. Add "version: 2" as its first line.']);
    expect(messages('version: 3\n')).toEqual(['tep.yml:1: version 3 was written by a newer tep; this one reads versions 1 and 2. Upgrade tep, or run tep config to write a version 2 file.']);
    expect(messages('version: one\n')).toEqual(['tep.yml:1: version must be 1 or 2; found the text "one".']);
  });

  it('unknown keys, at the top and in a section, with the likeliest one meant and the ones there are', () => {
    expect(messages('version: 1\nrule:\n  max-length: 3\n')).toEqual([
      'tep.yml:2: unknown key "rule" in the top level. Did you mean rules? The keys there are: version, mode, site, rules, options, sentence, swaps, output.',
    ]);
    expect(messages('version: 1\nrules:\n  max-lenght: 30\n')).toEqual([
      'tep.yml:3: unknown key "max-lenght" in rules. Did you mean max-length? The keys there are: min-length, max-length, min-uppercase, min-lowercase, min-digits, min-symbols, symbols, spaces.',
    ]);
    expect(messages('version: 1\noptions:\n  swap: 2\n')[0]).toMatch(/^tep\.yml:3: unknown key "swap" in options\. Did you mean swaps\?/);
    expect(messages('version: 1\nswaps:\n  of: []\n')[0]).toMatch(/^tep\.yml:3: unknown key "of" in swaps\. Did you mean off\?/);
  });

  it('a section that is not a map', () => {
    expect(messages('version: 1\nrules: 12\n')).toEqual(['tep.yml:2: rules must be a map of keys; found 12.']);
    expect(messages('version: 1\noptions: [1]\n')).toEqual(['tep.yml:2: options must be "preset" (the typing mode\'s own options) or a map of option values; found a list.']);
  });

  it('an unknown mode or site preset, with the names there are', () => {
    expect(messages('version: 1\nmode: two-fingers\n')[0]).toBe(
      'tep.yml:2: mode: "two-fingers" is not a typing mode. The typing modes are: two-finger, ten-finger, one-handed, quick (or minimal-quick). Did you mean two-finger?',
    );
    expect(messages('version: 1\nsite: bank\n')[0]).toMatch(/^tep\.yml:2: site: "bank" is not a site preset\. The site presets are: typical-site, /);
    expect(messages('version: 1\nmode: 3\n')[0]).toMatch(/^tep\.yml:2: mode: the typing mode must be one of /);
  });

  it('values out of range or of the wrong kind, with the key, what was found and what is expected', () => {
    expect(messages('version: 1\nrules:\n  min-length: 0\n  spaces: yes\n  symbols: "!a"\noutput:\n  count: 50\n')).toEqual([
      'tep.yml:3: rules.min-length must be from 1 to 128; found 0.',
      'tep.yml:4: rules.spaces must be true or false; found "yes".',
      'tep.yml:5: rules.symbols cannot include the letter "a": the letter "a" is not a symbol; letters and digits are always allowed, so list only symbols.',
      'tep.yml:7: output.count must be from 1 to 20; found 50.',
    ]);
  });

  it('every problem at once, in line order, each followed by its line', () => {
    const p = problems('version: 1\nrules:\n  min-length: 0\n  max-length: 999\n');
    expect(p.title).toBe('tep.yml is not a valid tep config (2 problems):');
    expect(p.details).toEqual([
      'tep.yml:3: rules.min-length must be from 1 to 128; found 0.',
      '      3 |   min-length: 0',
      'tep.yml:4: rules.max-length must be from 1 to 128; found 999.',
      '      4 |   max-length: 999',
    ]);
  });

  it('a file of one long line with a problem at every comma: still a config error listing each, the line quoted cut short', () => {
    const p = problems(`version: 1\nrules: [${','.repeat(60_000)}]\n`);
    expect(p.title).toBe('tep.yml is not a valid tep config (60000 problems):');
    expect(p.details).toHaveLength(120_000);
    expect(p.details[0]).toMatch(/^tep\.yml:2: Unexpected , in flow sequence\./);
    expect(p.details[1]).toBe(`      2 | rules: [${','.repeat(189)}...`);
    // A line as long as a config's own are is quoted whole.
    const whole = `  symbols: abc ${'#'.repeat(185)}`;
    expect(whole).toHaveLength(200);
    expect(problems(`version: 1\nrules:\n${whole}\n`).details[1]).toBe(`      3 | ${whole}`);
  });

  it('bad swaps: not a built-in, a malformed entry, a custom swap the core refuses, a copy of a built-in, a duplicate', () => {
    expect(
      messages(`version: 1
swaps:
  off: [zz>q, 3]
  custom:
    - { from: PH, to: f }
    - ph
    - { from: cat, to: k@ }
    - { from: cat, to: k@ }
    - { from: o, to: 0 }
    - { from: ph, to: f }
`),
    ).toEqual([
      'tep.yml:3: swaps.off entry 2 must be a built-in swap written "from>to", such as "a>@"; found 3.',
      'tep.yml:3: swaps.off entry 1: "zz>q" is not a built-in swap. Built-in swaps are written "from>to", such as "a>@" or "ph>f".',
      'tep.yml:5: swaps.custom entry 1: PH>f: Replace: 1-8 lowercase letters.',
      'tep.yml:6: swaps.custom entry 2 must be a map with "from" and "to", such as { from: ph, to: f }; found the text "ph".',
      'tep.yml:8: swaps.custom entry 4: cat>k@ is listed twice (also entry 3).',
      'tep.yml:9: swaps.custom entry 5: "to" must be text; found 0. Put it in double quotes, as in to: "0".',
      'tep.yml:10: swaps.custom entry 6: ph>f is a built-in swap already, so it needs no custom entry.',
    ]);
  });
});

describe('serializeConfig', () => {
  const today = '2026-10-20';
  const models: ConfigModel[] = [
    { ...emptyModel(), typingMode: 'two-finger', site: 'typical-site' },
    {
      appMode: 'sentences',
      typingMode: 'quick',
      rules: { 'min-length': 10, 'max-length': 20, 'min-uppercase': 1, 'min-digits': 1, 'min-symbols': 1, symbols: '!#&*,:', spaces: false },
      options: { strength: 45, shortest: true, comfort: 'strict', separator: '#', swaps: 1 },
      sentence: { 'target-length': null, shrink: 'vowels' },
      swaps: { disabled: ['a>@'], custom: [{ from: 'cat', to: 'k@' }, { from: 'oo', to: '0' }, { from: 'e', to: '1e3' }] }, // a swap to a digit must come back as text
      output: { count: 3, sort: 'memorability' },
    },
    { ...emptyModel(), site: 'nist-passphrase', rules: { 'max-length': 40 }, options: { separator: ' ' } },
  ];

  it('round-trips: written, then read, gives the same model', () => {
    for (const model of models) {
      const text = serializeConfig(model, today);
      const back = parseConfig(text, 'x').model;
      expect(back, text).toEqual({ ...model, appMode: 'sentences', typingMode: model.typingMode ?? 'ten-finger', swaps: model.swaps });
    }
  });

  it('writes the header, version 2, the modes with their choices, the preset\'s note and quoted symbols', () => {
    const text = serializeConfig(models[0]!, today);
    expect(text.split('\n').slice(0, 7)).toEqual([
      '# tep config, written by `tep config` on 2026-10-20.',
      '# Run `tep g` in this directory, or `tep g -c <this file>`. Edit it by hand or run `tep config` again.',
      'version: 2',
      'app-mode: sentences         # sentences',
      'typing-mode: two-finger     # two-finger | ten-finger | one-handed | quick',
      '',
      'site: typical-site          # 12-32, A + 1 + #',
    ]);
    expect(text).toContain('options: preset             # the Two-finger options as tep sets them, now and as they change');
    expect(serializeConfig(models[1]!, today)).toContain('  symbols: "!#&*,:"');
    expect(serializeConfig(models[1]!, today)).toContain('  separator: "#"');
    expect(serializeConfig(models[1]!, today)).toContain('    - { from: oo, to: "0" }'); // bare, 0 would read back as a number
  });

  it('resolves to the same requirements as the model it came from', () => {
    for (const model of models) {
      const a = resolve(layerOf({ model, lines: {}, file: 'x' }), flagsLayer({}), { tty: true });
      const b = resolve(layerOf(parseConfig(serializeConfig(model, today), 'x')), flagsLayer({}), { tty: true });
      expect(b.generation).toEqual(a.generation);
      expect(b.typingMode).toBe(a.typingMode);
    }
  });
});

describe('files on disk', () => {
  const dir = scratch('tep-config-');

  it('loads a file', () => {
    const path = join(dir, 'ok.yml');
    writeFileSync(path, 'version: 1\nmode: quick\n');
    expect(loadConfig(path, 'ok.yml').model.typingMode).toBe('quick');
  });

  it('a missing file says so and how to make it', () => {
    expect(() => readConfigFile(join(dir, 'nope.yml'), 'nope.yml')).toThrow(expect.objectContaining({ exitCode: EXIT.config, title: 'nope.yml does not exist.', details: ['Check the path, or run "tep config nope.yml" to write it.'] }));
  });

  it('a directory says to name the file', () => {
    mkdirSync(join(dir, 'sub'));
    expect(() => readConfigFile(join(dir, 'sub'), 'sub')).toThrow(expect.objectContaining({ title: 'sub is a directory, not a config file.' }));
  });

  it('a file far too big to be a config is refused without reading it', () => {
    const path = join(dir, 'big.yml');
    writeFileSync(path, 'x'.repeat(MAX_CONFIG_BYTES + 1));
    expect(() => readConfigFile(path, 'big.yml')).toThrow(expect.objectContaining({ title: 'big.yml is 64 KB, too big to be a tep config (they are a few hundred bytes).' }));
  });

  it('writes atomically, leaving no temporary file, a new file at mode 0644', () => {
    const path = join(dir, 'w.yml');
    writeAtomic(path, 'version: 1\n');
    expect(readFileSync(path, 'utf8')).toBe('version: 1\n');
    expect(statSync(path).mode & 0o777).toBe(0o644);
    writeAtomic(path, 'version: 1\nmode: quick\n');
    expect(readFileSync(path, 'utf8')).toBe('version: 1\nmode: quick\n');
    expect(readdirSync(dir).filter((f) => f.endsWith('.tmp'))).toEqual([]);
  });

  it('follows a symlink to the file it points to, and keeps an existing file\'s mode', () => {
    const real = join(dir, 'real.yml');
    writeFileSync(real, 'version: 1\n', { mode: 0o600 });
    const link = join(dir, 'link.yml');
    symlinkSync(real, link);
    writeAtomic(link, 'version: 1\nmode: quick\n', undefined, 'link.yml');
    expect(lstatSync(link).isSymbolicLink()).toBe(true); // the link is still a link
    expect(readFileSync(real, 'utf8')).toBe('version: 1\nmode: quick\n'); // and the real file is what changed
    expect(statSync(real).mode & 0o777).toBe(0o600);
  });

  it('names the file as the user wrote it when a write fails', () => {
    expect(() => writeAtomic(join(dir, 'missing-dir', 'x.yml'), 'version: 1\n', undefined, 'missing-dir/x.yml')).toThrow(expect.objectContaining({ title: 'missing-dir/x.yml could not be written: its directory does not exist.' }));
  });

  it('a failed write leaves the old file as it was, removes the temporary file, and says why', () => {
    const path = join(dir, 'keep.yml');
    writeFileSync(path, 'old\n');
    const removed: string[] = [];
    const failing = (code: string): WriteFs => ({
      openSync: () => 7,
      writeFileSync: () => {
        throw Object.assign(new Error('nope'), { code });
      },
      fsyncSync: () => {},
      closeSync: () => {},
      renameSync: () => {
        throw new Error('must not rename');
      },
      unlinkSync: (p) => void removed.push(String(p)),
    });
    const collision = { ...failing('EEXIST'), openSync: () => { throw new Error('already exists'); } };
    expect(() => writeAtomic(path, 'new', collision)).toThrow();
    expect(removed).toEqual([]);
    expect(() => writeAtomic(path, 'new\n', failing('ENOSPC'))).toThrow(expect.objectContaining({ exitCode: EXIT.config, title: `${path} could not be written: the disk is full.`, details: ['Nothing was changed.'] }));
    expect(() => writeAtomic(path, 'new\n', failing('EACCES'))).toThrow(expect.objectContaining({ title: `${path} could not be written: permission denied.` }));
    expect(readFileSync(path, 'utf8')).toBe('old\n');
    expect(removed).toHaveLength(2);
    expect(removed[0]).toMatch(/\.keep\.yml\.\d+\.\w+\.tmp$/);
  });

  it('a directory that does not exist says so', () => {
    expect(() => writeAtomic(join(dir, 'no', 'such', 'x.yml'), 'v')).toThrow(expect.objectContaining({ title: expect.stringMatching(/could not be written: its directory does not exist\.$/) }));
  });

  it('the defaults written out are the defaults read back', () => {
    const r = resolve(layerOf(parseConfig(serializeConfig(emptyModel(), '2026-10-20'), 'x')), flagsLayer({}), { tty: true });
    expect(r.generation.req).toEqual({ ...DEFAULT_REQUIREMENTS, count: 5 });
  });
});
