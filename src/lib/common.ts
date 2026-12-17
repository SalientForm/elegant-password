// The most common passwords (the language's common-passwords.json, the
// domain commonPasswords, from SecLists). A password that is exactly one of them is not allowed anywhere
// in the app or tep: a suggestion that comes out as one is dropped, the
// tester says so, and My list refuses it. An attacker tries these first, in
// this order, so its Strength is the guesses that takes (strength.ts). Only
// an exact match counts: "Password1" is not "password1".

import { derived, domain } from './catalog';
import { plain } from './messages';

/** Each password's place on the list, 1 for the most common. */
const ranks = () => derived('common.ranks', (c) => new Map(domain('commonPasswords', c).passwords.map((p, i) => [p, i + 1])));

/** Where the password stands on the list, 1 for the most common; undefined when it is not on it. */
export const commonRank = (password: string): number | undefined => ranks().get(password);

/** How many passwords the list holds. */
export const commonPasswordCount = (): number => domain('commonPasswords').passwords.length;

/** What the app says about a password on the list. */
export const commonPasswordProblem = (rank: number) => plain('core.common.problem', { rank, count: commonPasswordCount() });
