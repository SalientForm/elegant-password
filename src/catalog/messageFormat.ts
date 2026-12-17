// How a message is written (languages/<code>/messages/*.json): a small subset of ICU MessageFormat, read into parts
// once for each catalogue. The loader reads every message to check it (load.ts); the formatter, src/lib/messages.ts,
// reads each the same way, on first use, and fills it in.
//
//   {name}                              a value, as it is: "{length} characters"
//   {name, number}                      a number in the language's locale: "10,001"
//   {name, list}                        a list joined with the language's words: "a, b and c" (no Oxford comma)
//   {name, list, or}                    the same with "or": "a, b or c"
//   {n, plural, one {…} other {…}}      the case the language's plural rule picks for n (Intl.PluralRules of its
//                                       locale: English has one and other); =2 {…} picks an exact number first. In a
//                                       case, # is n as it is ("3"), as a value is; write {n, number} for "1,000"
//   <code> <strong> <em> <a href="…">   tags, left in the text by msg() for the web's <Message>, taken out by plain();
//                                       an href may hold values ("{url}"). Each tag is closed in the same text it opens
//
// A backslash makes the next character itself: \{ \} \# \< \\ (in JSON, "\\{"). Nothing else is special, so an
// apostrophe is always an apostrophe, and a < that starts none of the four tags is a <. Values are never read as
// message syntax: a symbol list with "<" or "{" in it is put in as it is.

/** The plural cases a message may name: CLDR's categories, and an exact number written =n. */
const PLURAL_CASE = /^(?:zero|one|two|few|many|other|=\d+)$/;
/** Characters that are never syntax, in a run (sticky: read from lastIndex). */
const PLAIN_RUN = /[^\\{}#<"]+/y;
/** The tags a message may hold. */
export const MESSAGE_TAGS = ['code', 'strong', 'em', 'a'] as const;
export type MessageTag = (typeof MESSAGE_TAGS)[number];

/** One part of a read message. */
export type MessagePart =
  | string
  | { readonly arg: string; readonly type?: 'number' | 'list'; readonly style?: 'and' | 'or' }
  | { readonly arg: string; readonly type: 'plural'; readonly cases: Readonly<Record<string, readonly MessagePart[]>> }
  /** The number a plural case is for. */
  | { readonly pound: true }
  | { readonly tag: MessageTag; readonly close?: true; readonly href?: readonly MessagePart[] };

/** A message that could not be read: what is wrong, and where. */
export class MessageSyntaxError extends Error {
  constructor(
    message: string,
    readonly at: number,
  ) {
    super(`${message} (at character ${at + 1})`);
    this.name = 'MessageSyntaxError';
  }
}

/** A message read into its parts. Throws a MessageSyntaxError when it is not written as above. */
export function parseMessage(source: string): readonly MessagePart[] {
  let i = 0;
  const fail = (what: string, at = i): never => {
    throw new MessageSyntaxError(what, at);
  };
  const space = () => {
    while (i < source.length && /\s/.test(source[i]!)) i++;
  };
  const word = (what: string) => {
    space();
    const m = /^[A-Za-z_][\w]*/.exec(source.slice(i));
    if (!m) fail(`expected ${what}`);
    i += m![0].length;
    space();
    return m![0];
  };

  /** A run of parts up to `end` (a "}" closing a case, a '"' closing an href, or the end). */
  const parts = (end: '}' | '"' | '', inPlural: boolean): MessagePart[] => {
    const out: MessagePart[] = [];
    const open: { tag: MessageTag; at: number }[] = [];
    let text = '';
    const flush = () => {
      if (text) out.push(text);
      text = '';
    };
    for (;;) {
      if (i >= source.length) {
        if (end) fail(end === '}' ? 'a plural case is not closed with }' : 'an href is not closed with "');
        break;
      }
      const c = source[i]!;
      if (end && c === end) break;
      if (c === '\\') {
        if (i + 1 >= source.length) fail('a backslash ends the message: write \\\\ for a backslash');
        text += source[i + 1];
        i += 2;
      } else if (c === '{') {
        flush();
        out.push(placeholder());
      } else if (c === '}') {
        fail('a } that closes nothing: write \\} for a brace');
      } else if (c === '#' && inPlural) {
        flush();
        out.push({ pound: true });
        i++;
      } else if (c === '<' && end !== '"') {
        const tag = tagAt();
        if (!tag) {
          text += c;
          i++;
          continue;
        }
        flush();
        if (tag.close) {
          const last = open.pop();
          if (!last || last.tag !== tag.tag) fail(`</${tag.tag}> closes ${last ? `<${last.tag}>` : 'no tag'}`);
        } else open.push({ tag: tag.tag, at: i });
        out.push(tag.part);
        i = tag.next;
      } else {
        // A run of characters none of which can be syntax, taken whole: most of a message is plain text.
        PLAIN_RUN.lastIndex = i;
        const run = PLAIN_RUN.exec(source)?.[0] ?? c;
        text += run;
        i += run.length;
      }
    }
    if (open.length) fail(`<${open.at(-1)!.tag}> is not closed`, open.at(-1)!.at);
    flush();
    return out;
  };

  /** The tag starting at i, if it is one of the four: its part, and where the text after it starts. */
  const tagAt = (): { tag: MessageTag; close: boolean; part: MessagePart; next: number } | undefined => {
    const m = /^<(\/?)(code|strong|em|a)(?: href="|>)/.exec(source.slice(i));
    if (!m) return undefined;
    const tag = m[2] as MessageTag;
    const close = m[1] === '/';
    if (!m[0].endsWith('"')) {
      if (tag === 'a' && !close) fail('<a> needs an href: <a href="{url}">');
      return { tag, close, part: close ? { tag, close: true } : { tag }, next: i + m[0].length };
    }
    if (close || tag !== 'a') fail(`<${m[1]}${tag}> takes no href`);
    const start = i;
    i += m[0].length;
    const href = parts('"', false);
    i++; // the closing quote
    if (source[i] !== '>') fail('<a href="…"> is not closed with >');
    const next = i + 1;
    i = start;
    return { tag, close, part: { tag, href }, next };
  };

  /** A placeholder: i is at its "{". */
  const placeholder = (): MessagePart => {
    const start = i;
    i++;
    const arg = word('a name after {');
    if (source[i] === '}') {
      i++;
      return { arg };
    }
    if (source[i] !== ',') fail(`expected , or } after {${arg}`);
    i++;
    const type = word(`a type after {${arg},`);
    if (type === 'number') {
      if (source[i] !== '}') fail(`{${arg}, number} takes nothing more`);
      i++;
      return { arg, type };
    }
    if (type === 'list') {
      let style: 'and' | 'or' = 'and';
      if (source[i] === ',') {
        i++;
        const s = word(`and or or after {${arg}, list,`);
        if (s !== 'and' && s !== 'or') fail(`a list is joined with and or or, not ${s}`);
        style = s as 'and' | 'or';
      }
      if (source[i] !== '}') fail(`expected } after {${arg}, list`);
      i++;
      return { arg, type, style };
    }
    if (type !== 'plural') fail(`{${arg}, ${type}}: the types are number, list and plural`, start);
    if (source[i] !== ',') fail(`expected , and the cases after {${arg}, plural`);
    i++;
    const cases: Record<string, readonly MessagePart[]> = {};
    for (;;) {
      space();
      if (source[i] === '}') break;
      const m = /^[^\s{}]+/.exec(source.slice(i));
      if (!m || !PLURAL_CASE.test(m[0])) fail(`expected a plural case (one, other, =2…) in {${arg}, plural}`);
      const name = m![0];
      if (Object.hasOwn(cases, name)) fail(`the case ${name} is named twice`);
      i += name.length;
      space();
      if (source[i] !== '{') fail(`expected { after the case ${name}`);
      i++;
      cases[name] = parts('}', true);
      i++;
    }
    if (!Object.hasOwn(cases, 'other')) fail(`{${arg}, plural} has no other case`, start);
    i++;
    return { arg, type: 'plural', cases };
  };

  const out = parts('', false);
  return out;
}

/** The names of the values a message takes, each once. */
export function messageArgs(parts: readonly MessagePart[]): string[] {
  const names = new Set<string>();
  const walk = (ps: readonly MessagePart[]) => {
    for (const p of ps) {
      if (typeof p === 'string') continue;
      if ('arg' in p) {
        names.add(p.arg);
        if (p.type === 'plural') for (const c of Object.values(p.cases)) walk(c);
      } else if ('href' in p && p.href) walk(p.href);
    }
  };
  walk(parts);
  return [...names];
}
