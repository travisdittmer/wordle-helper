import { ALLOWED_WORDS, NON_CANONICAL_ANSWERS, POSSIBLE_WORDS, WORDLIST_META } from '../wordlists';

export const legalGuesses = Array.from(new Set([...ALLOWED_WORDS, ...POSSIBLE_WORDS]));

// The generator appends confirmed answers, then any still-unconfirmed manual overrides.
const confirmedEnd = POSSIBLE_WORDS.length - WORDLIST_META.appendedFromOverridesCount;
const confirmed = POSSIBLE_WORDS.slice(0, confirmedEnd);
const overrides = POSSIBLE_WORDS.slice(confirmedEnd);

export function puzzleCandidates(pastCounts: ReadonlyMap<string, number>, includeOverrides = false) {
  const pool = confirmed.filter(word => !NON_CANONICAL_ANSWERS.has(word) || pastCounts.has(word));
  if (includeOverrides) pool.push(...overrides);
  return pool;
}
