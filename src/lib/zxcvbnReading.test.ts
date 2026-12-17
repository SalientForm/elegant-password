import { describe, expect, it } from 'vitest';
import { scorePassword } from './index';

import { zxcvbnReading } from './zxcvbnEntry';
import { zxcvbnLine } from './readings';
import { zxcvbnBand } from './zxcvbnReading';
import { zxcvbnBands, ZXCVBN_LABELS } from './readings';
import { limits } from './catalog';

describe("reading zxcvbn's crack time", () => {
  it('turns crack times into four words', () => {
    expect(zxcvbnBand('less than a second', 'x').label).toBe('very weak');
    expect(zxcvbnBand('2 minutes', 'x')).toEqual({ label: 'very weak', fill: 23 });
    expect(zxcvbnBand('3 hours', 'x')).toEqual({ label: 'weak', fill: 36 });
    expect(zxcvbnBand('1 day', 'x')).toEqual({ label: 'weak', fill: 49 });
    expect(zxcvbnBand('20 days', 'x')).toEqual({ label: 'weak', fill: 49 });
    expect(zxcvbnBand('4 months', 'x')).toEqual({ label: 'good', fill: 62 });
    expect(zxcvbnBand('3 years', 'x')).toEqual({ label: 'good', fill: 75 });
    expect(zxcvbnBand('centuries', 'short')).toEqual({ label: 'strong', fill: 88 });
    expect(zxcvbnBand('centuries', 'sixteen chars ok')).toEqual({ label: 'strong', fill: 100 });
  });

  it('says it in one line', () => {
    expect(zxcvbnLine({ label: 'strong', crackTime: 'centuries' })).toBe('zxcvbn: strong (centuries to crack)');
  });
});

describe("zxcvbn's colour bands", () => {
  it('puts strong and good in green, weak in yellow and very weak in red', () => {
    expect(ZXCVBN_LABELS.map((l) => zxcvbnBands()[l])).toEqual(['low', 'mid', 'high', 'high']);
  });
});

describe("the package's zxcvbn entry", () => {
  it('reads a password of up to 128 characters and refuses a longer one at once, in the words scorePassword uses', async () => {
    // zxcvbn's matching grows faster than the password: 2,000 letters took 37 s. No length is left open.
    const longest = 'a'.repeat(limits().maxLength);
    expect((await zxcvbnReading(longest)).label).toBe('very weak');
    const refusal = (call: () => unknown) => { try { call(); } catch (e) { return e as Error; } return undefined; };
    for (const over of [`${longest}a`, 'ab1!'.repeat(500), 'a'.repeat(100_000)]) {
      const started = performance.now();
      const refused = await zxcvbnReading(over).then(() => undefined, (e: Error) => e);
      expect(performance.now() - started).toBeLessThan(100);
      expect(refused).toBeInstanceOf(RangeError);
      expect(refused!.message).toBe(`The password is ${over.length} characters; ${limits().maxLength} is the most this tool scores.`);
      expect(refused!.message).toBe(refusal(() => scorePassword(over, ''))!.message);
    }
  });
});
