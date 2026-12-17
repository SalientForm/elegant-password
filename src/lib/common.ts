// The most common passwords (the language's common-passwords.json, from
// SecLists). A password that is exactly one of them is not allowed anywhere
// in the app or tep: a suggestion that comes out as one is dropped, the
// tester says so, and My list refuses it. An attacker tries these first, in
// this order, so its Strength is the guesses that takes (strength.ts). Only
// an exact match counts: "Password1" is not "password1".

import { catalog, derived } from './catalog';

/** Each password's place on the list, 1 for the most common. */
const ranks = () => derived('common.ranks', (c) => new Map(c.language.commonPasswords.passwords.map((p, i) => [p, i + 1])));

/** Where the password stands on the list, 1 for the most common; undefined when it is not on it. */
export const commonRank = (password: string): number | undefined => ranks().get(password);

/** How many passwords the list holds. */
export const commonPasswordCount = (): number => catalog().language.commonPasswords.passwords.length;

/** What the app says about a password on the list. */
export const commonPasswordProblem = (rank: number) =>
  `Not allowed: number ${rank.toLocaleString('en')} of the ${commonPasswordCount().toLocaleString('en')} most common passwords, which attackers try first`;
