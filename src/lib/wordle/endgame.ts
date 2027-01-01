import { feedbackPattern, type Pattern } from './feedback';

// A bit per answer. Each additional answer doubles the number of possible subsets.
export const EXACT_LIMIT = 14;

type Move = { guess: string; hit: number; groups: number[] };
type Value = { guess: string; wins: number; cost: number };

/** In normal mode two guesses with identical miss groups and hit are interchangeable. */
function distinctMoves(candidates: readonly string[], allowed: readonly string[]): Move[] {
  const seen = new Set<string>();
  const moves: Move[] = [];
  for (const guess of new Set([...candidates, ...allowed])) {
    const buckets = new Map<Pattern, number>();
    let hit = 0;
    for (let i = 0; i < candidates.length; i++) {
      const pattern = feedbackPattern(guess, candidates[i]);
      if (pattern === 'GGGGG') hit = 1 << i;
      else buckets.set(pattern, (buckets.get(pattern) ?? 0) | (1 << i));
    }
    // Map insertion order is first answer in each group, independent of color labels.
    const groups = [...buckets.values()];
    const key = groups.join(',');
    if (seen.has(key)) continue;
    seen.add(key);
    moves.push({ guess, hit, groups });
  }
  // Try possible hits and high-coverage probes early to tighten the cost bound.
  return moves.sort((a, b) => Number(!!b.hit) - Number(!!a.hit) || b.groups.length - a.groups.length);
}

/**
 * Normal mode, fixed priors. Maximize the mass solved within the budget, then
 * minimize total weighted attempts. Losses consume all remaining attempts.
 * Unnormalized sums let each branch contribute directly to its parent.
 */
export function exactEndgame(
  candidates: readonly string[],
  weights: readonly number[],
  allowed: readonly string[],
  turns: number,
) {
  const size = candidates.length;
  if (size < 1 || size > EXACT_LIMIT || weights.length !== size || !Number.isInteger(turns) || turns < 1) {
    throw new Error('Invalid endgame state.');
  }
  if (weights.some(w => !Number.isFinite(w) || w < 0) || !weights.some(w => w > 0)) {
    throw new Error('Endgame weights must be nonnegative with positive total.');
  }
  const full = (1 << size) - 1;
  const mass = new Float64Array(full + 1);
  const favorite = new Uint8Array(full + 1);
  for (let mask = 1; mask <= full; mask++) {
    const bit = mask & -mask;
    const i = 31 - Math.clz32(bit);
    const rest = mask ^ bit;
    mass[mask] = mass[rest] + weights[i];
    favorite[mask] = !rest || weights[i] >= weights[favorite[rest]] ? i : favorite[rest];
  }
  const moves = distinctMoves(candidates, allowed);
  const memo = Array.from({ length: turns + 1 }, () => new Map<number, Value>());

  function solve(mask: number, left: number): Value {
    const cached = memo[left].get(mask);
    if (cached) return cached;
    const total = mass[mask];
    const top = favorite[mask];
    if (left === 1 || (mask & (mask - 1)) === 0) {
      return { guess: candidates[top], wins: weights[top], cost: total };
    }

    const epsilon = total * 1e-12;
    let best: Value = { guess: '', wins: -1, cost: Infinity };
    for (const move of moves) {
      const hit = mass[move.hit & mask];
      // Every miss costs at least one more guess. A guaranteed win that meets
      // this bound cannot be improved by this move or by any later pure probe.
      if (best.wins >= total - epsilon && best.cost <= 2 * total - hit + epsilon) {
        if (!move.hit) break;
        continue;
      }
      // In each miss group only one answer can win on the next attempt.
      // The rest must spend at least a third attempt, even with perfect play.
      if (left >= 3 && best.wins >= total - epsilon) {
        let bound = 2 * total - hit;
        for (const group of move.groups) {
          const sub = group & mask;
          if (sub) bound += mass[sub] - weights[favorite[sub]];
        }
        if (bound >= best.cost - epsilon) continue;
      }
      let wins = hit;
      let cost = total;
      for (const group of move.groups) {
        const sub = group & mask;
        if (!sub) continue;
        if (sub === mask) {
          // A wasted turn can never improve a policy in normal mode.
          wins = -1;
          break;
        }
        if (left === 2 || (sub & (sub - 1)) === 0) {
          wins += weights[favorite[sub]];
          cost += mass[sub];
        } else {
          const child = solve(sub, left - 1);
          wins += child.wins;
          cost += child.cost;
        }
      }
      if (wins > best.wins + epsilon ||
          (Math.abs(wins - best.wins) <= epsilon && cost < best.cost - epsilon)) {
        best = { guess: move.guess, wins, cost };
      }
    }
    memo[left].set(mask, best);
    return best;
  }

  const result = solve(full, turns);
  return {
    guess: result.guess,
    score: Math.min(1, result.wins / mass[full]),
    expectedAttempts: result.cost / mass[full],
  };
}
