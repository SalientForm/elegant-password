// The package's second entry, @salientform/elegant-passwords/zxcvbn: the
// zxcvbn badge's reading of a password, with the library (about 400 KB
// gzipped) loaded on first use, so a caller that never shows the badge
// never loads it. The web app runs the same reading (src/state/zxcvbnCheck.ts).

import { readingOf, type ZxcvbnReading } from './zxcvbnReading';

export type { ZxcvbnLabel, ZxcvbnReading } from './zxcvbnReading';

/**
 * The most characters a password may have: MAX_LENGTH in validation.ts, as
 * scorePassword's. Written out here so that the built entry still loads
 * nothing but zxcvbn; a test holds the two together.
 */
const MAX_PASSWORD_LENGTH = 128;

/**
 * zxcvbn's word for a password and its crack time for an offline attack on
 * a slow hash. Rejects with a RangeError, in scorePassword's words, for a
 * password longer than the front ends' fields hold (128 characters, as
 * UTF-16 units), before the library is loaded: zxcvbn's work grows faster
 * than the password (2,000 letters took 37 s), so no length is left open.
 */
export async function zxcvbnReading(password: string): Promise<ZxcvbnReading> {
  if (password.length > MAX_PASSWORD_LENGTH) throw new RangeError(`The password is ${password.length} characters; ${MAX_PASSWORD_LENGTH} is the most this tool scores.`);
  const { default: zxcvbn } = await import('zxcvbn');
  return readingOf(zxcvbn(password), password);
}
