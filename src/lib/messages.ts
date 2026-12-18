// The core's messages: every user-facing text, by id, from the installed
// catalogue's messages (languages/<code>/messages/*.json), filled in by a
// small subset of ICU MessageFormat (src/catalog/messageFormat.ts says how a
// message is written). An id is the file's name and the message's key:
// `core.validation.tooLong` is the key `validation.tooLong` of core.json.
// core.json is the base's; every other file is a domain (`messages.web`),
// looked up by the id's file when the message is read, so a message file
// loaded after the first message was read is found all the same, and one
// not loaded yet throws, naming its domain.
//
// msg() keeps a message's tags (<code>, <strong>, <em>, <a href>) for the
// web's <Message>; plain() takes them out, for tep and every other plain
// text. Each message is read once for each catalogue, on first use, so a
// call only fills it in. A message that does not exist, or a value it needs
// and was not given, throws: both are mistakes in the code, never in what a
// user typed.

import { parseMessage, type MessagePart, type MessageTag } from '../catalog/messageFormat';
import { DOMAIN_NAMES } from '../catalog/names';
import { catalog, catalogInstalled, derived, domain, shellMessages, type DomainName } from './catalog';

/** The values a message is filled in with: text and numbers, and lists for {name, list}. */
export type MessageParams = Readonly<Record<string, string | number | readonly string[]>>;

/**
 * A message filled in as a tree, for a front end that draws its tags as
 * elements (the web's <Message>): runs of text, and tags holding their own
 * runs. A value is always text in it, never a tag, whatever it holds.
 */
export type MessageNode = string | { readonly tag: MessageTag; readonly href?: string; readonly children: readonly MessageNode[] };

/**
 * A message's text by its full id, from the base's core.json or the domain
 * of its file; undefined when there is no such message. Throws when the
 * file's domain is not loaded. Before a catalogue is installed there are the
 * web app's shell messages alone.
 */
function textOf(id: string): string | undefined {
  const dot = id.indexOf('.');
  if (dot < 0) return undefined;
  const file = id.slice(0, dot);
  const key = id.slice(dot + 1);
  const own = (texts: Readonly<Record<string, string>> | undefined) => (texts && Object.hasOwn(texts, key) ? texts[key] : undefined);
  if (file === 'shell' && !catalogInstalled()) return own(shellMessages());
  const c = catalog();
  const name = `messages.${file}`;
  const texts: Readonly<Record<string, string>> | undefined = file === 'core' ? c.language.messages.core : (DOMAIN_NAMES as readonly string[]).includes(name) ? domain(name as DomainName & `messages.${string}`, c) : undefined;
  return own(texts);
}

/** Messages read so far, by id: each is read once for each catalogue. */
const readMessages = () => (catalogInstalled() ? derived('messages.read', () => new Map<string, readonly MessagePart[]>()) : new Map<string, readonly MessagePart[]>());

// The language's way of writing lists, numbers and plurals, each made on first use: an Intl object costs milliseconds
// to make (its locale's data is loaded then), which a tep run that writes no number or plural need not pay.
const listWords = () => catalog().language.language.list;
const numberFormat = () => derived('messages.number', (c) => new Intl.NumberFormat(c.language.language.locale));
const pluralRules = () => derived('messages.plural', (c) => new Intl.PluralRules(c.language.language.locale));

/** A message read into its parts, or a thrown error naming the id when there is none. */
function partsOf(id: string): readonly MessagePart[] {
  const read = readMessages();
  let parts = read.get(id);
  if (!parts) {
    const text = textOf(id);
    if (text === undefined) throw new Error(`No message ${id} in the catalogue.`);
    read.set(id, (parts = parseMessage(text)));
  }
  return parts;
}

/** Whether the installed catalogue has a message by this id (throwing, as reading it would, when its file's domain is not loaded). */
export const has = (id: string): boolean => readMessages().has(id) || textOf(id) !== undefined;

/** Items joined with the language's list words, without the Oxford comma: "a, b and c". */
export function joinList(items: readonly string[], style: 'and' | 'or' = 'and'): string {
  if (items.length < 2) return items[0] ?? '';
  const list = listWords();
  return `${items.slice(0, -1).join(list.separator)}${list[style]}${items.at(-1)}`;
}

/** Items joined with the language's list separator alone, for a run of items with no "and": "a, b, c". */
export const commas = (items: readonly string[]): string => items.join(listWords().separator);

/** A number in the language's locale: 10001 -> "10,001". */
export const formatNumber = (n: number): string => numberFormat().format(n);

function render(id: string, parts: readonly MessagePart[], params: MessageParams | undefined, tags: boolean, n?: number): string {
  const value = (name: string) => {
    if (!params || !Object.hasOwn(params, name)) throw new Error(`The message ${id} needs {${name}}.`);
    return params[name]!;
  };
  const numberValue = (name: string) => {
    const v = value(name);
    if (typeof v !== 'number') throw new Error(`The message ${id} needs {${name}} as a number.`);
    return v;
  };
  let out = '';
  for (const p of parts) {
    if (typeof p === 'string') out += p;
    else if ('pound' in p) out += String(n);
    else if ('tag' in p) {
      if (tags) out += p.close ? `</${p.tag}>` : p.href ? `<${p.tag} href="${render(id, p.href, params, tags, n)}">` : `<${p.tag}>`;
    } else if (p.type === 'plural') {
      const count = numberValue(p.arg);
      const chosen = p.cases[`=${count}`] ?? p.cases[pluralRules().select(count)] ?? p.cases.other!;
      out += render(id, chosen, params, tags, count);
    } else if (p.type === 'number') out += formatNumber(numberValue(p.arg));
    else if (p.type === 'list') {
      const v = value(p.arg);
      if (!Array.isArray(v)) throw new Error(`The message ${id} needs {${p.arg}} as a list.`);
      out += joinList(v as readonly string[], p.style);
    } else {
      const v = value(p.arg);
      if (Array.isArray(v)) throw new Error(`The message ${id} needs {${p.arg}} as text or a number, not a list.`);
      out += String(v);
    }
  }
  return out;
}

/** A message filled in, its tags kept (for the web's <Message>). */
export const msg = (id: string, params?: MessageParams): string => render(id, partsOf(id), params, true);

/** A message filled in as plain text: its tags taken out (for tep and every other plain text). */
export const plain = (id: string, params?: MessageParams): string => render(id, partsOf(id), params, false);

/**
 * A message filled in as runs of text and tags, each tag holding what it
 * encloses (for the web's <Message>, which draws a tag as its element):
 * "Run <code>tep g</code> now" is ["Run ", { tag: "code", children: ["tep g"] }, " now"]. Text next to text is
 * one run. Unlike msg()'s string, a value or an escaped \<code> is text here, never a tag.
 */
export function msgNodes(id: string, params?: MessageParams): readonly MessageNode[] {
  const root: MessageNode[] = [];
  const outer: MessageNode[][] = [];
  let into = root;
  const text = (t: string) => {
    if (!t) return;
    const last = into.length - 1;
    if (typeof into[last] === 'string') into[last] += t;
    else into.push(t);
  };
  const walk = (parts: readonly MessagePart[], n?: number) => {
    for (const p of parts) {
      if (typeof p !== 'string' && 'tag' in p) {
        if (p.close) into = outer.pop()!;
        else {
          const children: MessageNode[] = [];
          into.push(p.href ? { tag: p.tag, href: render(id, p.href, params, false, n), children } : { tag: p.tag, children });
          outer.push(into);
          into = children;
        }
      } else if (typeof p !== 'string' && 'type' in p && p.type === 'plural') {
        // A case may hold tags of its own (closed within it), so it is walked, not rendered.
        const count = params?.[p.arg];
        if (typeof count !== 'number') text(render(id, [p], params, false, n));
        else walk(p.cases[`=${count}`] ?? p.cases[pluralRules().select(count)] ?? p.cases.other!, count);
      } else text(render(id, [p], params, false, n));
    }
  };
  walk(partsOf(id));
  return root;
}
