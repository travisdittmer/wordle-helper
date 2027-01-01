import { ANSWERS_BY_DATE } from './answersByDate';

const ORIGIN = Date.UTC(2021, 5, 19);
const DAY_MS = 86_400_000;

/** Local puzzle day, counted in calendar days so DST cannot shift the index. */
export function puzzleIndex(now = new Date()): number {
  return (Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) - ORIGIN) / DAY_MS;
}

/** UTC calendar representation, also used for seasonal weighting in replays. */
export function puzzleDate(index: number): Date {
  return new Date(ORIGIN + index * DAY_MS);
}

export function countsBefore(index: number): Map<string, number> {
  const counts = new Map<string, number>();
  for (let i = 0; i < Math.min(index, ANSWERS_BY_DATE.length); i++) {
    const word = ANSWERS_BY_DATE[i];
    counts.set(word, (counts.get(word) ?? 0) + 1);
  }
  return counts;
}

export function pastAnswerCounts(now = new Date()) {
  return countsBefore(puzzleIndex(now));
}

export function pastAnswerWeight(
  useCount: number,
  config?: { usedOnce: number; usedTwice: number },
): number {
  if (useCount === 0) return 1.0;
  if (useCount === 1) return config?.usedOnce ?? 0.04;
  // Used 2+ times — very unlikely to be used again but not impossible
  return config?.usedTwice ?? 0.01;
}
