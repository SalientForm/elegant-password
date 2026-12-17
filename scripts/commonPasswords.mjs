// Writes src/catalog/languages/en/common-passwords.json from SecLists'
// 10k-most-common.txt, the list of the most common passwords an exact match
// with which is never allowed. Run with `pnpm common:passwords [file]`: with
// a file it reads that copy, else it downloads the list at the pinned commit.
// The list is data, never code: one JSON string a password, most common
// first, with the page it came from.
import { readFileSync, writeFileSync } from 'node:fs';

const COMMIT = '913b327317496d062bcc7cace524aaad8a693be2';
const PATH = 'Passwords/Common-Credentials/10k-most-common.txt';
const URL_RAW = `https://raw.githubusercontent.com/danielmiessler/SecLists/${COMMIT}/${PATH}`;
const OUT = new URL('../src/catalog/languages/en/common-passwords.json', import.meta.url).pathname;

const file = process.argv[2];
const text = file ? readFileSync(file, 'utf8') : await (await fetch(URL_RAW)).text();
const lines = text.replace(/\r\n?/g, '\n').split('\n').filter((l) => l !== '');
if (lines.length < 9000 || new Set(lines).size !== lines.length) throw new Error(`unexpected list: ${lines.length} lines`);

const source = `https://github.com/danielmiessler/SecLists/blob/${COMMIT}/${PATH}`;
writeFileSync(OUT, `{\n  "source": ${JSON.stringify(source)},\n  "passwords": [\n${lines.map((l) => `    ${JSON.stringify(l)}`).join(',\n')}\n  ]\n}\n`);
console.log(`wrote ${lines.length} passwords to ${OUT}`);
