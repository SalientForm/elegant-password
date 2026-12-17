// The plain shapes a site's requirements are written with: what goes
// between words, and one rule's check. A module of their own, without
// imports, so anything can name them; the requirements themselves, their
// defaults and their rule checks are in validation.ts, and generate.ts
// re-exports all of it, so callers keep one import for requirements.

/**
 * What goes between words: 'auto' (Automatic: see resolveSeparator), ''
 * (nothing), or one character: a space, or any symbol the site allows.
 */
export type Separator = string;

export interface RequirementCheck {
  rule: string;
  met: boolean;
  how: string;
}
