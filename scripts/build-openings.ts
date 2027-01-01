import { writeFileSync } from 'node:fs';
import { feedbackCode } from '../src/lib/wordle/feedback';
import { cacheReplayPatterns, searchMidgame } from '../src/lib/wordle/search';
import { legalGuesses, puzzleCandidates } from '../src/lib/wordle/vocabulary';

// Empty history is essential. Never use past/future solution order to build the book.
const curated = puzzleCandidates(new Map());
const book: Record<string, Record<number, string[]>> = {};
cacheReplayPatterns(legalGuesses);
for (const opener of ['slate', 'salet', 'tarse', 'reast', 'crate', 'trace', 'stare', 'raise']) {
  const entries: Record<number, string[]> = {};
  const groups = new Map<number, string[]>();
  for (const word of curated) {
    const pattern = feedbackCode(opener, word);
    if (pattern === 242) continue;
    if (!groups.has(pattern)) groups.set(pattern, []);
    groups.get(pattern)!.push(word);
  }
  for (const [pattern, group] of groups) {
    if (group.length <= 2) entries[pattern] = group;
    else searchMidgame(group, group.map(() => 1), legalGuesses, 5, 'balanced', {
      build: ranked => { entries[pattern] = ranked.slice(0, 12); },
    });
  }
  book[opener] = entries;
  console.log(opener, groups.size, 'branches');
}
writeFileSync('src/data/openings.json', JSON.stringify(book) + '\n');
