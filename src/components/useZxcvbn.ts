import { useEffect, useState } from 'react';
import type { ZxcvbnReading } from '../lib/zxcvbnReading';
import { cachedReading } from '../state/zxcvbnCheck';

/** A zxcvbn reading as a badge shows it: the reading, still being worked out, or not available. */
export type ZxcvbnState = ZxcvbnReading | 'pending' | 'failed';

/**
 * What the zxcvbn library says about a password, worked out in this browser
 * (src/state/zxcvbnCheck.ts). A reading already kept with the password
 * (a My list entry) is used as it is.
 */
export function useZxcvbn(password: string | undefined, kept?: ZxcvbnReading): ZxcvbnState | undefined {
  const [state, setState] = useState<{ password: string; reading: ZxcvbnState } | undefined>();
  useEffect(() => {
    if (password === undefined || kept) {
      setState(undefined);
      return;
    }
    let live = true;
    cachedReading(password).then(
      (reading) => live && setState({ password, reading }),
      () => live && setState({ password, reading: 'failed' }),
    );
    return () => {
      live = false;
    };
  }, [password, kept]);
  if (password === undefined) return undefined;
  if (kept) return kept;
  return state?.password === password ? state.reading : 'pending';
}
