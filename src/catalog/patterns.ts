// How the rules-text vocabulary's patterns are written (languages/<code>/rule-text.json):
// regular-expression sources, with two additions so a pattern reads as what it says:
//
//   {name}       a piece, from the file's `pieces`, put in where it is named ("\\b{minCue}{label}{n}"). A piece may
//                name other pieces; none may name itself, however far round.
//   ["a", "b"]   alternatives, any one of which matches. A pattern written as a list is the list joined with "|"; a
//                piece written as one goes in as one group, "(?:a|b)", so its alternatives never reach past it.
//
// Placeholders are a name in braces, a letter first, so a count such as "\\d{1,3}" or "{0,2}" is never one. The
// loader expands every pattern and checks that it compiles (load.ts); the reader, src/lib/ruleText.ts, compiles
// them the same way, once for each catalogue, and adds the flags its matching needs.

/** One pattern, or alternatives, as rule-text.json writes them. */
export type Alternatives = string | readonly string[];

const PLACEHOLDER = /\{([A-Za-z]\w*)\}/g;

/** A pattern's alternatives as one source: "a|b". */
export const joined = (pattern: Alternatives): string => (typeof pattern === 'string' ? pattern : pattern.join('|'));

/**
 * A pattern with every piece it names put in: the source to compile.
 * Throws when it names a piece the file does not have, or a piece that
 * names itself.
 */
export function expandPattern(pattern: Alternatives, pieces: Readonly<Record<string, Alternatives>>): string {
  const expand = (source: string, within: readonly string[]): string =>
    source.replace(PLACEHOLDER, (_, name: string) => {
      const piece = Object.hasOwn(pieces, name) ? pieces[name] : undefined;
      if (piece === undefined) throw new Error(`{${name}} names no piece: the pieces are ${Object.keys(pieces).join(', ') || 'none'}`);
      if (within.includes(name)) throw new Error(`the piece {${name}} names itself (${[...within, name].join(' -> ')})`);
      const source = expand(joined(piece), [...within, name]);
      return typeof piece === 'string' ? source : `(?:${source})`;
    });
  return expand(joined(pattern), []);
}
