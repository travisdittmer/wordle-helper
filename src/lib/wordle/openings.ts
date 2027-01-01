import data from '../../data/openings.json';
import { feedbackCode } from './feedback';

const book: Record<string, Record<number, string[]>> = data;

export function bookMoves(firstGuess: string, survivor: string): readonly string[] {
  return book[firstGuess]?.[feedbackCode(firstGuess, survivor)] ?? [];
}

// Score relative to a three-guess solution. Immediate hits save two turns,
// second guesses save one and only one answer per miss pattern can win in
// three. Charge the rest another turn plus a correction for crowded groups.
export function adaptiveOpening(
  candidates: readonly string[], weights: readonly number[], allowed: readonly string[],
) {
  const order = candidates.map((_, i) => i).sort((a, b) => weights[b] - weights[a]);
  const legal = new Set(allowed);
  let best: string | undefined;
  let lowest = Infinity;
  const seen = new Int32Array(243);
  const counts = new Int32Array(243);
  let epoch = 0;
  for (const opener of Object.keys(book)) {
    if (!legal.has(opener)) continue;
    const groups = new Map<number, number[]>();
    let cost = 0;
    for (const i of order) {
      const clue = feedbackCode(opener, candidates[i]);
      if (clue === 242) {
        cost -= 2 * weights[i];
        continue;
      }
      if (!groups.has(clue)) groups.set(clue, []);
      groups.get(clue)!.push(i);
    }
    for (const [clue, group] of groups) {
      const favorite = group[0];
      if (group.length <= 2) {
        cost -= weights[favorite];
        continue;
      }
      let minimum = Infinity;
      for (const guess of [candidates[favorite], ...(book[opener][clue] ?? [])]) {
        if (!legal.has(guess)) continue;
        epoch++;
        let value = 0;
        for (const i of group) {
          const pattern = feedbackCode(guess, candidates[i]);
          if (pattern === 242) value -= weights[i];
          else if (seen[pattern] !== epoch) {
            seen[pattern] = epoch;
            counts[pattern] = 1;
          } else {
            value += weights[i] * (1 + 0.05 * Math.min(10, counts[pattern]++ - 1));
          }
        }
        minimum = Math.min(minimum, value);
      }
      cost += minimum;
    }
    if (cost < lowest) {
      best = opener;
      lowest = cost;
    }
  }
  return best;
}
