// tep's entry: it installs the catalogue before anything runs, and one that
// fails its check stops tep with exit code 4 (a configuration that is not
// valid), naming the file and the path of each problem.

import { describe, expect, it } from 'vitest';
import { bundled, BUNDLED_PARTS, catalog, loadCatalog, useCatalog } from '../lib/catalog';
import { EXIT } from './errors';
import { main } from './main';
import { fakeIo } from './testing';

/** A catalogue whose language file fails its check. */
const broken = () => {
  const { files } = BUNDLED_PARTS.language;
  return loadCatalog({ ...BUNDLED_PARTS, language: { folder: 'languages/en', files: { ...files, language: { ...(files.language as object), hooks: 'English!' } } } });
};

describe('tep and its catalogue', () => {
  it('runs on the bundled catalogue, installed first', async () => {
    const io = fakeIo();
    expect(await main(['g'], io, bundled)).toBe(EXIT.ok);
    expect(catalog()).toBe(bundled());
  });

  it('exits with code 4, naming the file and the path, when the catalogue fails its check; nothing runs', async () => {
    const io = fakeIo();
    expect(await main(['g'], io, broken)).toBe(EXIT.config);
    expect(io.out()).toBe('');
    expect(io.err()).toMatch(/^tep g: error: tep's configuration library is not valid, so tep cannot start\.\n {2}languages\/en\/language\.json at hooks: hooks the code does not have: the language hooks are en\n {2}This is a bug in tep: please report it at https:\/\/github\.com\/SalientForm\/elegant-password\/issues\.\n$/);
    expect(catalog()).toBe(bundled()); // the catalogue installed before stays
  });

  it('says so in its own words, reading no message: there may be no catalogue to read them from', async () => {
    // The installed catalogue has none of tep's messages, as when the bundled one itself fails its check.
    const { files } = BUNDLED_PARTS.language;
    const silent = loadCatalog({ ...BUNDLED_PARTS, language: { folder: 'languages/en', files: { ...files, messages: { ...(files.messages as object), cli: {} } } } });
    useCatalog(silent);
    try {
      const io = fakeIo();
      expect(await main(['g'], io, broken)).toBe(EXIT.config);
      expect(io.err()).toMatch(/^tep g: error: tep's configuration library is not valid, so tep cannot start\.\n/);
    } finally {
      useCatalog(bundled());
    }
  });

  it('is the same for every command, help included', async () => {
    for (const args of [[], ['help'], ['config'], ['--version']]) expect(await main(args, fakeIo(), broken)).toBe(EXIT.config);
  });
});
