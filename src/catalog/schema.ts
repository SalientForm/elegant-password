// The catalogue's schema: one zod schema for each kind of file, grouped into
// the three parts a catalogue is made of (README.md). A part is an object
// with one key per file, named after the file: the language part's
// `language` is languages/<code>/language.json. Every object is strict, so a
// key the schema does not know is a mistake caught at load, not data the code
// silently never reads. The schemas grow phase by phase as the data moves in
// (docs/plans/2026-12-17-configuration-library-plan.md).

import { z } from 'zod';

/** An id as a configuration names it: lowercase words joined by hyphens. */
const id = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'an id is lowercase letters and digits joined by hyphens');

// ---------------------------------------------------------------- shared/

/** shared/limits.json: every limit a user can meet, and every work budget (spec §5.7). Empty until phase 5. */
export const limitsSchema = z.strictObject({});

/** The part every language shares. */
export const sharedSchema = z.strictObject({
  limits: limitsSchema,
});

// ---------------------------------------------------------------- layouts/<id>/

/** layouts/<id>/layout.json: a keyboard layout. Only its id until phase 3 brings the rows, fingers and reaches. */
export const layoutFileSchema = z.strictObject({
  /** The layout's folder name: "us-qwerty". */
  id,
});

/** A keyboard layout. */
export const layoutSchema = z.strictObject({
  layout: layoutFileSchema,
});

// ---------------------------------------------------------------- languages/<code>/

/** languages/<code>/language.json: what the core needs to know about the language itself. */
export const languageFileSchema = z.strictObject({
  /** The locale numbers and lists are formatted in: "en". */
  locale: z.string().min(1),
  /** Which language hooks (src/lib/language.ts) its algorithms use: "en". */
  hooks: id,
});

/** A language. */
export const languageSchema = z.strictObject({
  language: languageFileSchema,
});

// ---------------------------------------------------------------- the catalogue

/** A value and everything in it read-only, as a loaded catalogue is frozen. */
export type DeepReadonly<T> = T extends (infer U)[] ? readonly DeepReadonly<U>[] : T extends object ? { readonly [K in keyof T]: DeepReadonly<T[K]> } : T;

export type Shared = DeepReadonly<z.infer<typeof sharedSchema>>;
export type Layout = DeepReadonly<z.infer<typeof layoutSchema>>;
export type Language = DeepReadonly<z.infer<typeof languageSchema>>;

/** A catalogue: one shared part, one keyboard layout and one language, checked and frozen. */
export interface Catalog {
  readonly shared: Shared;
  readonly layout: Layout;
  readonly language: Language;
}

/** The three parts, by the name `Catalog` gives them. */
export type PartName = keyof Catalog;

/** Each part's schema. */
export const PART_SCHEMAS = { shared: sharedSchema, layout: layoutSchema, language: languageSchema } as const satisfies Record<PartName, z.ZodType>;
