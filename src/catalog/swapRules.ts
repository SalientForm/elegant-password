// The notation a swap set's rules are written in (languages/<code>/swaps.json):
// rules separated by white space, each `from>to`, with an optional position
// written straight after `from`:
//
//   a>@         anywhere `a` is found
//   s^>z        only at the very end of the word ("cows" -> "cowz")
//   c!eiyhk>k   not when the next letter is one of e i y h k (a soft "c" stays a "c")
//
// `from` is lowercase letters, so the position marks and the first `>` can
// never be part of it; `to` is the rest of the rule, any characters but
// white space, so a rule may swap to `^`, `!` or `>` and still read one way
// ("l>!", "ll>!!"). The notation covers the catalogue's own sets only: the
// user's own swaps are kept as { from, to } pairs (the swaps panel, the
// stored settings, a configuration's `swaps.custom`), never written in it.
// A rule's key, as `swaps.off` names it, is `from>to` without its position.

/** One rule of a swap set: replace `from` with `to`, where the position allows. */
export interface SwapRule {
  from: string;
  to: string;
  /** Only at the very end of the word. */
  end?: boolean;
  /** Not when the next letter is one of these. */
  notBefore?: string;
}

const RULE = /^(\p{Ll}+)(?:(\^)|!(\p{Ll}+))?>(\S*)$/u;

/** A rules text's rules as written, one per white-space-separated token: "" for none. */
export const ruleTokens = (text: string): string[] => text.split(/\s+/).filter(Boolean);

/** One rule read from its notation, or undefined when it is not a rule. */
export function parseRule(token: string): SwapRule | undefined {
  const m = RULE.exec(token);
  if (!m) return undefined;
  const [, from, end, notBefore, to] = m as unknown as [string, string, string | undefined, string | undefined, string];
  return { from, to, ...(end ? { end: true } : {}), ...(notBefore ? { notBefore } : {}) };
}

/** Every rule of a rules text, in order. Throws on a token that is not a rule: the loader has refused such a catalogue already. */
export function parseRules(text: string): SwapRule[] {
  return ruleTokens(text).map((token) => {
    const rule = parseRule(token);
    if (!rule) throw new SyntaxError(`"${token}" is not a swap rule: write from>to, from^>to or from!letters>to`);
    return rule;
  });
}

/** Whether a rule carries a position (word end, or not before some letters). */
export const hasPosition = (rule: SwapRule): boolean => !!rule.end || rule.notBefore !== undefined;
