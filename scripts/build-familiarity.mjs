import { createRequire } from 'node:module';
import { readFileSync, writeFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
const entries = require('subtlex-word-frequencies');
const license = readFileSync(require.resolve('subtlex-word-frequencies/license'), 'utf8');
const bands = {};
for (const { word, count } of entries) {
  if (!/^[a-zA-Z]{5}$/.test(word)) continue;
  // Only ship the band, not individual counts. Negative means usually capitalized.
  const band = [2, 10, 50, 200, 1000, Infinity].findIndex(limit => count <= limit) + 1;
  bands[word.toLowerCase()] = word === word.toLowerCase() ? band : -band;
}
writeFileSync('src/data/familiarity.json', JSON.stringify(bands) + '\n');
writeFileSync('public/subtlex-license.txt', 'SUBTLEX-US frequency bands derived from subtlex-word-frequencies 2.0.0\nhttps://github.com/words/subtlex-word-frequencies\n\n' + license);
