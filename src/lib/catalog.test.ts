// The core's accessor: the installed catalogue is the one the core reads, and
// a table derived from it follows it, so a table can never keep the data of
// the catalogue that was installed when its module was imported.

import { afterEach, describe, expect, it, vi } from 'vitest';
import { bundled, BUNDLED_PARTS, catalog, derived, loadCatalog, useCatalog } from './catalog';

/** The bundled catalogue with another locale: the smallest change a derived table can see. */
const modified = () => loadCatalog({ ...BUNDLED_PARTS, language: { folder: 'languages/xx', files: { language: { locale: 'en-GB', hooks: 'en' } } } });

afterEach(() => useCatalog(bundled()));

describe('the installed catalogue', () => {
  it('is the bundled one in the tests, as in the front ends (src/test.setup.ts)', () => {
    expect(catalog()).toBe(bundled());
  });

  it('is the one installed last', () => {
    const other = modified();
    useCatalog(other);
    expect(catalog()).toBe(other);
  });

  it('falls back to the bundled one when none was installed', async () => {
    vi.resetModules();
    const fresh = await import('./catalog');
    expect(fresh.catalog()).toBe(fresh.bundled());
    vi.resetModules();
  });
});

describe('a derived table', () => {
  let builds = 0;
  const locale = () => derived('test.locale', (c) => {
    builds++;
    return c.language.language.locale.toUpperCase();
  });

  it('is built once for each catalogue, follows another catalogue when installed, and comes back with the bundled one', () => {
    builds = 0;
    expect(locale()).toBe('EN');
    expect(locale()).toBe('EN');
    expect(builds).toBe(1);

    useCatalog(modified());
    expect(locale()).toBe('EN-GB');
    expect(builds).toBe(2);

    useCatalog(bundled());
    expect(locale()).toBe('EN');
    expect(builds).toBe(2); // the bundled catalogue's table was kept
  });

  it('is kept apart from another key on the same catalogue', () => {
    expect(derived('test.other', () => 'other')).toBe('other');
    expect(locale()).toBe('EN');
  });
});
