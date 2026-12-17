// @vitest-environment jsdom
//
// <Message>: a message's tags drawn as elements from its parts, its values and escaped tags always text, and the
// same markup as the JSX it stands in for.

import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { bundledWeb, BUNDLED_PARTS, loadCatalog, useCatalog, type Catalog } from '../lib/catalog';
import { msgNodes } from '../lib/messages';
import { Message } from './Message';

const MESSAGES: Record<string, string> = {
  'test.tags': 'Run <code>tep g</code>, <strong>now</strong> or <em>later</em>.',
  'test.nested': '<strong>Hint: <em>{hint}</em></strong> and more',
  'test.link': 'What the <a href="{url}">zxcvbn</a> library says',
  'test.escaped': 'A \\<code> is text, and so is {value}',
  'test.plural': '{n, plural, one {<strong>#</strong> swap} other {<strong>#</strong> swaps}} in <code>{word}</code>',
  'test.plain': 'No tags at all: {n, number} of them',
};

function withMessages(extra: Record<string, string>): Catalog {
  const language = BUNDLED_PARTS.language;
  const messages = language.files.messages as Catalog['language']['messages'];
  return loadCatalog({ ...BUNDLED_PARTS, language: { ...language, files: { ...language.files, messages: { ...messages, web: { ...messages.web, ...extra } } } } });
}

const html = (id: string, params?: Parameters<typeof msgNodes>[1]) => render(<p><Message id={id} params={params} /></p>).container.innerHTML;

describe('a message read into runs and tags', () => {
  afterEach(() => useCatalog(bundledWeb()));

  it('holds each tag with what it encloses, and joins text next to text into one run', () => {
    useCatalog(withMessages(MESSAGES));
    expect(msgNodes('web.test.tags')).toEqual(['Run ', { tag: 'code', children: ['tep g'] }, ', ', { tag: 'strong', children: ['now'] }, ' or ', { tag: 'em', children: ['later'] }, '.']);
    expect(msgNodes('web.test.nested', { hint: 'otters' })).toEqual([{ tag: 'strong', children: ['Hint: ', { tag: 'em', children: ['otters'] }] }, ' and more']);
    expect(msgNodes('web.test.link', { url: 'https://example.com/?a=1&b=2' })).toEqual(['What the ', { tag: 'a', href: 'https://example.com/?a=1&b=2', children: ['zxcvbn'] }, ' library says']);
    expect(msgNodes('web.test.plain', { n: 10001 })).toEqual(['No tags at all: 10,001 of them']);
  });

  it('keeps a value and an escaped tag as text, never a tag', () => {
    useCatalog(withMessages(MESSAGES));
    expect(msgNodes('web.test.escaped', { value: '<em>x</em>' })).toEqual(['A <code> is text, and so is <em>x</em>']);
  });

  it('walks the plural case chosen, tags and all', () => {
    useCatalog(withMessages(MESSAGES));
    expect(msgNodes('web.test.plural', { n: 1, word: 'a>@' })).toEqual([{ tag: 'strong', children: ['1'] }, ' swap in ', { tag: 'code', children: ['a>@'] }]);
    expect(msgNodes('web.test.plural', { n: 3, word: 'x' })).toEqual([{ tag: 'strong', children: ['3'] }, ' swaps in ', { tag: 'code', children: ['x'] }]);
  });

  it('throws for a value it needs and was not given, as msg() does', () => {
    useCatalog(withMessages(MESSAGES));
    expect(() => msgNodes('web.test.nested')).toThrow('The message web.test.nested needs {hint}.');
    expect(() => msgNodes('web.test.plural', { n: 'two', word: 'x' })).toThrow('needs {n} as a number');
  });
});

describe('<Message>', () => {
  afterEach(() => {
    cleanup();
    useCatalog(bundledWeb());
  });

  it('draws the tags as elements, the same markup as the JSX it stands in for', () => {
    useCatalog(withMessages(MESSAGES));
    expect(html('web.test.tags')).toBe(render(<p>Run <code>tep g</code>, <strong>now</strong> or <em>later</em>.</p>).container.innerHTML);
    expect(html('web.test.nested', { hint: 'a & b' })).toBe('<p><strong>Hint: <em>a &amp; b</em></strong> and more</p>');
  });

  it('opens a link in a new tab with no referrer, as every link to another site in the app does', () => {
    useCatalog(withMessages(MESSAGES));
    expect(html('web.test.link', { url: 'https://example.com/' })).toBe(
      render(
        <p>
          What the{' '}
          <a href="https://example.com/" target="_blank" rel="noreferrer">
            zxcvbn
          </a>{' '}
          library says
        </p>,
      ).container.innerHTML,
    );
  });

  it('shows a value and an escaped tag as text', () => {
    useCatalog(withMessages(MESSAGES));
    expect(html('web.test.escaped', { value: '<strong>x</strong>' })).toBe('<p>A &lt;code&gt; is text, and so is &lt;strong&gt;x&lt;/strong&gt;</p>');
  });
});
