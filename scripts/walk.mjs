// The files under a folder, for the scripts that read the tree.
import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

/** Every file under `dir` whose name passes `test`, the folders named in `skip` left out. */
export function* walk(dir, test, skip = ['node_modules']) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) {
      if (!skip.includes(name)) yield* walk(p, test, skip);
    } else if (test(name)) yield p;
  }
}
