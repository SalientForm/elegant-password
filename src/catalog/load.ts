// Loading a catalogue: each part checked against its schema, then the parts
// checked against each other, then frozen. A front end loads one at startup
// and installs it (src/lib/catalog.ts); a check that fails stops startup
// with the file and the path of every problem. `bundled()` is the English
// catalogue this folder holds, built once.

import language from './languages/en/language.json';
import layout from './layouts/us-qwerty/layout.json';
import { PART_SCHEMAS, type Catalog, type PartName } from './schema';
import limits from './shared/limits.json';

/** One part as read from its folder: the folder, for messages, and each file's contents by its name without ".json". */
export interface PartFiles {
  /** The part's folder within the catalogue: "languages/en". */
  folder: string;
  files: Readonly<Record<string, unknown>>;
}

/** The files of a catalogue's three parts. */
export type CatalogParts = Record<PartName, PartFiles>;

/** A problem in one file: the file, the path within it ("" for the whole file), and what is wrong. */
export interface CatalogProblem {
  file: string;
  path: string;
  message: string;
}

/** A catalogue that failed its check. Its message names every problem; `file` and `path` are the first one's. */
export class CatalogError extends Error {
  readonly file: string;
  readonly path: string;

  constructor(readonly problems: readonly CatalogProblem[]) {
    super(`The configuration library is not valid: ${problems.map((p) => `${p.file}${p.path ? ` at ${p.path}` : ''}: ${p.message}`).join('; ')}.`);
    this.name = 'CatalogError';
    this.file = problems[0]?.file ?? '';
    this.path = problems[0]?.path ?? '';
  }
}

/** A key path as written in a message: "rows[2].keys". */
const pathText = (path: readonly PropertyKey[]) => path.map((k, i) => (typeof k === 'number' ? `[${k}]` : `${i ? '.' : ''}${String(k)}`)).join('');

/** A part checked by its schema: its data (a copy, so freezing it leaves the caller's objects alone), or each issue placed in its file. */
function checkPart(name: PartName, part: PartFiles | undefined): { data?: unknown; problems: CatalogProblem[] } {
  if (!part || typeof part !== 'object' || typeof part.files !== 'object' || part.files === null) {
    return { problems: [{ file: `(${name})`, path: '', message: 'the part is missing: a catalogue has a shared part, a layout and a language' }] };
  }
  const checked = PART_SCHEMAS[name].safeParse(part.files);
  if (checked.success) return { data: checked.data, problems: [] };
  const problems = checked.error.issues.flatMap((issue): CatalogProblem[] => {
    const [file, ...rest] = issue.path;
    // A file the part does not know comes as an unknown key of the part itself.
    if (file === undefined && issue.code === 'unrecognized_keys') {
      return issue.keys.map((key) => ({ file: `${part.folder}/${key}.json`, path: '', message: 'a file the catalogue does not know' }));
    }
    if (file === undefined) return [{ file: part.folder, path: '', message: issue.message }];
    return [{ file: `${part.folder}/${String(file)}.json`, path: pathText(rest), message: rest.length === 0 && issue.code === 'invalid_type' && issue.input === undefined ? 'the file is missing' : issue.message }];
  });
  return { problems };
}

/**
 * The parts checked against each other. None can disagree yet; as data moves
 * in, the checks of spec §5.1 go here: every message id the data names
 * exists, every preset's typing mode exists, every swap's characters are on
 * the layout, every word is spelled in the language's alphabet.
 */
function crossProblems(_catalog: Catalog, _parts: CatalogParts): CatalogProblem[] {
  return [];
}

/** Freeze plain data all the way down. */
function deepFreeze<T>(value: T): T {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    for (const v of Object.values(value)) deepFreeze(v);
    Object.freeze(value);
  }
  return value;
}

/**
 * A catalogue from its parts' files: each part checked by its schema, then
 * the parts against each other, the result frozen. Throws a CatalogError
 * naming every problem's file and path.
 */
export function loadCatalog(parts: CatalogParts): Catalog {
  const names = Object.keys(PART_SCHEMAS) as PartName[];
  const checked = names.map((name) => [name, checkPart(name, parts[name])] as const);
  const problems = checked.flatMap(([, c]) => c.problems);
  if (problems.length) throw new CatalogError(problems);
  const catalog = Object.fromEntries(checked.map(([name, c]) => [name, c.data])) as unknown as Catalog;
  const crossed = crossProblems(catalog, parts);
  if (crossed.length) throw new CatalogError(crossed);
  return deepFreeze(catalog);
}

/** The files of the bundled catalogue: the shared part, us-qwerty and English. */
export const BUNDLED_PARTS: CatalogParts = {
  shared: { folder: 'shared', files: { limits } },
  layout: { folder: 'layouts/us-qwerty', files: { layout } },
  language: { folder: 'languages/en', files: { language } },
};

let built: Catalog | undefined;

/** The bundled catalogue (us-qwerty, English), loaded on first use and the same object after. */
export function bundled(): Catalog {
  built ??= loadCatalog(BUNDLED_PARTS);
  return built;
}
