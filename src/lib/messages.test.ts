// The message formatter: a message's values, plurals, numbers, lists and
// tags filled in from the installed catalogue's messages, escapes read as
// the characters they stand for, and a message or value that is not there
// thrown as the code's mistake.

import { afterEach, describe, expect, it, vi } from 'vitest';
import { parseMessage } from '../catalog/messageFormat';
import { BASE_PARTS } from '../catalog/base';
import { complete, COMPLETE_DOMAINS } from '../catalog/complete';
import { loadCatalog } from '../catalog/load';
import { useCatalog, type Catalog } from './catalog';
import { formatNumber, has, joinList, msg, plain } from './messages';

const MESSAGES: Record<string, string> = {
  'test.name': 'Hello, {name}.',
  'test.twice': '{a} and {a} again, then {b}',
  'test.plural': '{n, plural, one {# digit} other {# digits}}',
  'test.exact': '{n, plural, =0 {no symbols} one {a symbol} other {# symbols}}',
  'test.nested': '{n, plural, one {one box of {m, plural, one {# egg} other {# eggs}}} other {# boxes}}',
  'test.poundOutside': 'A + 1 + #, and {n, plural, other {\\# is #}}',
  'test.number': 'one of the {n, number} most common passwords',
  'test.list': 'Choose {items, list, or}; need {needs, list}.',
  'test.tags': 'Run <code>tep g</code>, <strong>now</strong> or <em>later</em>: <a href="{url}">the docs</a>.',
  'test.escapes': 'A config: \\{ "version": 2 \\}, a backslash \\\\, a \\<code> that is no tag, and a < b.',
  'test.apostrophe': "the site's rules don't allow '{sep}'",
  'test.quotes': '“{char}” repeated',
};

/** The bundled catalogue with the test's messages added to core.json. */
function withMessages(extra: Record<string, string>): Catalog {
  const language = BASE_PARTS.language;
  const messages = language.files.messages as Catalog['language']['messages'];
  return loadCatalog({ ...BASE_PARTS, language: { ...language, files: { ...language.files, messages: { ...messages, core: { ...messages.core, ...extra } } } } }, COMPLETE_DOMAINS);
}

describe('a message filled in', () => {
  afterEach(() => useCatalog(complete()));
  const install = () => useCatalog(withMessages(MESSAGES));

  it('puts each value in where it is named, as it is', () => {
    install();
    expect(msg('core.test.name', { name: 'Sally' })).toBe('Hello, Sally.');
    expect(msg('core.test.twice', { a: 1234, b: 'x' })).toBe('1234 and 1234 again, then x');
    expect(msg('core.test.apostrophe', { sep: ';' })).toBe("the site's rules don't allow ';'");
    expect(msg('core.test.quotes', { char: 'a' })).toBe('“a” repeated');
  });

  it('picks the plural case by the language\'s rule, an exact number first, # the number as it is', () => {
    install();
    expect([0, 1, 2, 1000].map((n) => plain('core.test.plural', { n }))).toEqual(['0 digits', '1 digit', '2 digits', '1000 digits']);
    expect([0, 1, 5].map((n) => plain('core.test.exact', { n }))).toEqual(['no symbols', 'a symbol', '5 symbols']);
    expect(plain('core.test.nested', { n: 1, m: 1 })).toBe('one box of 1 egg');
    expect(plain('core.test.nested', { n: 1, m: 6 })).toBe('one box of 6 eggs');
    expect(plain('core.test.nested', { n: 3, m: 6 })).toBe('3 boxes');
    expect(plain('core.test.poundOutside', { n: 4 })).toBe('A + 1 + #, and # is 4');
  });

  it('writes {n, number} in the locale, as toLocaleString does', () => {
    install();
    expect(plain('core.test.number', { n: 10001 })).toBe(`one of the ${(10001).toLocaleString('en')} most common passwords`);
    expect(formatNumber(1234567.891)).toBe((1234567.891).toLocaleString('en'));
  });

  it('joins a list with the language\'s words, without the Oxford comma', () => {
    install();
    expect(plain('core.test.list', { items: ['A', 'B', 'C'], needs: ['a digit', 'a symbol'] })).toBe('Choose A, B or C; need a digit and a symbol.');
    expect(plain('core.test.list', { items: ['A'], needs: [] })).toBe('Choose A; need .');
    expect(joinList(['x', 'y', 'z'])).toBe('x, y and z');
    expect(joinList(['x', 'y'], 'or')).toBe('x or y');
  });

  it('keeps tags for the web with msg, and takes them out with plain', () => {
    install();
    expect(msg('core.test.tags', { url: 'https://example.com/?a=1' })).toBe('Run <code>tep g</code>, <strong>now</strong> or <em>later</em>: <a href="https://example.com/?a=1">the docs</a>.');
    expect(plain('core.test.tags', { url: 'https://example.com/' })).toBe('Run tep g, now or later: the docs.');
  });

  it('reads a backslash as making the next character itself, and leaves values unread', () => {
    install();
    expect(plain('core.test.escapes')).toBe('A config: { "version": 2 }, a backslash \\, a <code> that is no tag, and a < b.');
    expect(msg('core.test.escapes')).toBe('A config: { "version": 2 }, a backslash \\, a <code> that is no tag, and a < b.');
    expect(plain('core.test.name', { name: '<code>{x}</code> #' })).toBe('Hello, <code>{x}</code> #.');
  });

  it('throws for a message that is not there, and for a value it needs and was not given or was given as the wrong kind', () => {
    install();
    expect(has('core.test.name')).toBe(true);
    expect(has('core.test.missing')).toBe(false);
    expect(() => msg('core.test.missing')).toThrow('No message core.test.missing in the catalogue.');
    expect(() => msg('core.test.name')).toThrow('The message core.test.name needs {name}.');
    expect(() => msg('core.test.name', { other: 1 })).toThrow('needs {name}');
    expect(() => plain('core.test.plural', { n: 'two' })).toThrow('needs {n} as a number');
    expect(() => plain('core.test.list', { items: 'A', needs: [] })).toThrow('needs {items} as a list');
    expect(() => plain('core.test.name', { name: ['a'] })).toThrow('not a list');
  });

  it('follows the installed catalogue', () => {
    expect(has('core.test.name')).toBe(false);
    install();
    expect(has('core.test.name')).toBe(true);
    useCatalog(withMessages({ 'test.name': 'Hi {name}' }));
    expect(msg('core.test.name', { name: 'x' })).toBe('Hi x');
  });
});

describe('a message as it is written', () => {
  it('reads every message of the complete catalogue, the base\'s and every domain\'s', () => {
    const files: [string, Readonly<Record<string, string>>][] = [['core', complete().language.messages.core], ...Object.entries(COMPLETE_DOMAINS).filter(([name]) => name.startsWith('messages.')).map(([name, texts]) => [name, texts as Readonly<Record<string, string>>] as [string, Readonly<Record<string, string>>])];
    for (const [file, messages] of files) for (const text of Object.values(messages)) expect(() => parseMessage(text), `${file}: ${text}`).not.toThrow();
  });

  it.each([
    ['{name', 'expected , or } after {name'],
    ['a } alone', 'a } that closes nothing'],
    ['{n, plural, one {x}}', 'has no other case'],
    ['{n, plural, one {x} other {y}', 'expected a plural case'],
    ['{n, plural, few {x} other {y} few {z}}', 'the case few is named twice'],
    ['{n, plural, lots {x} other {y}}', 'expected a plural case'],
    ['{n, date}', 'the types are number, list and plural'],
    ['{n, list, but}', 'a list is joined with and or or'],
    ['<code>open', '<code> is not closed'],
    ['<em>a</strong>', '</strong> closes <em>'],
    ['<a>x</a>', '<a> needs an href'],
    ['ends with \\', 'a backslash ends the message'],
  ])('refuses %s', (text, problem) => {
    expect(() => parseMessage(text)).toThrow(problem);
  });
});

describe('before a catalogue is installed', () => {
  it('reads the shell\'s messages alone, and the catalogue\'s own once there is one', async () => {
    vi.resetModules(); // a page just opened: nothing installed
    const early = await import('./catalog');
    const { msgNodes, plain: say } = await import('./messages');
    early.useShellMessages({ 'app.title': 'Early', 'app.brand': 'by <strong>us</strong>' });
    expect(early.catalogInstalled()).toBe(false);
    expect(say('shell.app.title')).toBe('Early');
    expect(msgNodes('shell.app.brand')).toEqual(['by ', { tag: 'strong', children: ['us'] }]);
    expect(() => say('shell.app.nothing')).toThrow('No message shell.app.nothing in the catalogue.');
    expect(() => say('web.copy.label')).toThrow('No catalogue is installed');
    early.useCatalog((await import('../catalog/complete')).complete());
    expect(say('shell.app.title')).toBe('7he Eleg@nt Pa$$word!');
    expect(say('web.copy.label')).toBe('Copy');
  });
});
