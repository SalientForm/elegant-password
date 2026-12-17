// The catalogue's loader: the bundled catalogue passes its own check and is
// frozen, and a catalogue that fails names the file and the path of each
// problem, so a broken file stops startup with something to fix.

import { describe, expect, it } from 'vitest';
import { bundled, BUNDLED_PARTS, CatalogError, loadCatalog, type CatalogParts } from './load';

/** The bundled parts with one file's contents replaced. */
function withFile(part: keyof CatalogParts, file: string, contents: unknown): CatalogParts {
  return { ...BUNDLED_PARTS, [part]: { ...BUNDLED_PARTS[part], files: { ...BUNDLED_PARTS[part].files, [file]: contents } } };
}

/** The CatalogError loading these parts throws. */
function failure(parts: CatalogParts): CatalogError {
  try {
    loadCatalog(parts);
  } catch (e) {
    if (e instanceof CatalogError) return e;
    throw e;
  }
  throw new Error('the catalogue loaded');
}

describe('the bundled catalogue', () => {
  it('passes its check: us-qwerty and English', () => {
    const c = bundled();
    expect(c.layout.layout.id).toBe('us-qwerty');
    expect(c.language.language).toEqual({ locale: 'en', hooks: 'en' });
  });

  it('is built once, and frozen all the way down', () => {
    expect(bundled()).toBe(bundled());
    expect(Object.isFrozen(bundled())).toBe(true);
    expect(Object.isFrozen(bundled().language.language)).toBe(true);
    expect(() => {
      (bundled().language.language as { locale: string }).locale = 'fr';
    }).toThrow(TypeError);
  });

  it('leaves the files it was loaded from as they were', () => {
    loadCatalog(BUNDLED_PARTS);
    expect(Object.isFrozen(BUNDLED_PARTS.language.files.language)).toBe(false);
  });
});

describe('a catalogue that fails its check', () => {
  it('names the file and the path of a wrong value', () => {
    const e = failure(withFile('language', 'language', { locale: 7, hooks: 'en' }));
    expect(e.file).toBe('languages/en/language.json');
    expect(e.path).toBe('locale');
    expect(e.message).toMatch(/^The configuration library is not valid: languages\/en\/language\.json at locale: /);
  });

  it('names every problem, in every part', () => {
    const parts = withFile('language', 'language', { locale: '', hooks: 'Not An Id' });
    const e = failure({ ...parts, layout: { ...parts.layout, files: { layout: { id: 'us-qwerty', rows: [] } } } });
    expect(e.problems.map((p) => [p.file, p.path])).toEqual([
      ['layouts/us-qwerty/layout.json', ''],
      ['languages/en/language.json', 'locale'],
      ['languages/en/language.json', 'hooks'],
    ]);
    expect(e.problems[0]!.message).toMatch(/rows/); // a key the schema does not know is a mistake, not ignored data
  });

  it('names a file that is missing, and a file it does not know', () => {
    expect(failure({ ...BUNDLED_PARTS, shared: { folder: 'shared', files: {} } }).problems).toEqual([{ file: 'shared/limits.json', path: '', message: 'the file is missing' }]);
    expect(failure(withFile('shared', 'limts', {})).problems).toEqual([{ file: 'shared/limts.json', path: '', message: 'a file the catalogue does not know' }]);
  });

  it('names a part that is missing', () => {
    const { language: _, ...rest } = BUNDLED_PARTS;
    expect(failure(rest as CatalogParts).problems).toEqual([{ file: '(language)', path: '', message: 'the part is missing: a catalogue has a shared part, a layout and a language' }]);
  });
});
