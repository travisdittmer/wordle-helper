import { feedbackCode } from './feedback';

// A bit per answer. Each additional answer doubles the number of possible subsets.
export const EXACT_LIMIT = 14;
export const EXPANDED_LIMIT = 22;

/** Dense one-letter families have exponentially many unresolved subsets.
 * With five turns left, use the bounded search for those unusually slow boards. */
export function canExpand(candidates: readonly string[], turns: number) {
  if (candidates.length > EXPANDED_LIMIT) return false;
  if (turns < 5) return true;
  const counts = new Map<string, number>();
  for (const word of candidates) {
    for (let i = 0; i < 5; i++) {
      const key = word.slice(0, i) + '_' + word.slice(i + 1);
      const count = (counts.get(key) ?? 0) + 1;
      if (count > EXACT_LIMIT) return false;
      counts.set(key, count);
    }
  }
  return true;
}

type Move = { guess: string; hit: number; groups: number[] };
type Value = { guess: string; wins: number; cost: number };

/** In normal mode two guesses with identical miss groups and hit are interchangeable. */
function distinctMoves(candidates: readonly string[], allowed: readonly string[]): Move[] {
  const seen = new Set<string>();
  const moves: Move[] = [];
  const slots = new Uint8Array(243);
  const answers = candidates.map(word => word.toLowerCase());
  if (answers.some(word => word.length !== 5)) throw new Error('guess/answer must be length 5');
  for (const guess of new Set([...candidates, ...allowed])) {
    const word = guess.toLowerCase();
    if (word.length !== 5) throw new Error('guess/answer must be length 5');
    slots.fill(0);
    const groups: number[] = [];
    let hit = 0;
    for (let i = 0; i < candidates.length; i++) {
      const pattern = feedbackCode(word, answers[i]);
      if (pattern === 242) hit = 1 << i;
      else {
        // One-based group slots preserve first-answer ordering independent of colors.
        if (!slots[pattern]) slots[pattern] = groups.push(0);
        groups[slots[pattern] - 1] |= 1 << i;
      }
    }
    const key = groups.join(',');
    if (seen.has(key)) continue;
    seen.add(key);
    moves.push({ guess, hit, groups });
  }
  // Try possible hits and high-coverage probes early to tighten the cost bound.
  return moves.sort((a, b) => Number(!!b.hit) - Number(!!a.hit) || b.groups.length - a.groups.length);
}

function subsetTable(weights: readonly number[], offset: number, length: number) {
  const mass = new Float64Array(1 << length);
  const favorite = new Uint8Array(1 << length);
  for (let mask = 1; mask < mass.length; mask++) {
    const bit = mask & -mask;
    const i = offset + 31 - Math.clz32(bit);
    const rest = mask ^ bit;
    mass[mask] = mass[rest] + weights[i];
    favorite[mask] = !rest || weights[i] >= weights[favorite[rest]] ? i : favorite[rest];
  }
  return { mass, favorite };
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
  if (size < 1 || size > EXPANDED_LIMIT || weights.length !== size || !Number.isInteger(turns) || turns < 1) {
    throw new Error('Invalid endgame state.');
  }
  if (weights.some(w => !Number.isFinite(w) || w < 0) || !weights.some(w => w > 0)) {
    throw new Error('Endgame weights must be nonnegative with positive total.');
  }
  const full = (1 << size) - 1;
  // Two 11-bit tables cover 22 answers in 4,096 entries instead of 4,194,304.
  // Small games keep the original single table and summation order.
  const bits = size <= EXACT_LIMIT ? size : Math.ceil(size / 2);
  const lowMask = (1 << bits) - 1;
  const low = subsetTable(weights, 0, bits);
  const high = subsetTable(weights, bits, size - bits);
  function mass(mask: number) {
    return low.mass[mask & lowMask] + high.mass[mask >>> bits];
  }
  function favorite(mask: number) {
    const a = mask & lowMask, b = mask >>> bits;
    if (!a) return high.favorite[b];
    if (!b) return low.favorite[a];
    const i = low.favorite[a], j = high.favorite[b];
    return weights[i] >= weights[j] ? i : j;
  }
  const moves = distinctMoves(candidates, allowed);
  const memo = Array.from({ length: turns + 1 }, () => new Map<number, Value>());

  // If all guesses leave at most one unresolved bucket (e.g. _ILLS),
  // recurse only on that bucket. A probe that isolates a superset of the
  // letters is at least as good as a weaker probe at every descendant.
  const family = size <= EXACT_LIMIT ? [] : moves.map(move => {
    const collisions = move.groups.filter(mask => mask & (mask - 1));
    return { ...move, unresolved: collisions[0] ?? 0, single: collisions.length <= 1 };
  });
  const simple = size > EXACT_LIMIT && family.every(move => move.single);
  const probes = simple ? family.filter(move => !move.hit) : [];
  const reduced = simple ? family.filter(move => move.hit || !probes.some(other =>
    other.unresolved !== move.unresolved && !(other.unresolved & ~move.unresolved))) : [];

  function solveFamily(mask: number, left: number, total: number): Value {
    const epsilon = total * 1e-12;
    let best: Value = { guess: '', wins: -1, cost: Infinity };
    for (const move of reduced) {
      const sub = move.unresolved & mask;
      if (sub === mask) continue;
      const hit = mass(move.hit & mask);
      let cost = 2 * total - hit;
      let wins = total;
      if (sub && (sub & (sub - 1))) {
        const unresolved = mass(sub);
        const extra = unresolved - weights[favorite(sub)];
        if (left === 2) wins -= extra;
        else {
          if (best.wins >= total - epsilon && cost + extra >= best.cost - epsilon) continue;
          const child = solve(sub, left - 1);
          wins += child.wins - unresolved;
          cost += child.cost - unresolved;
        }
      }
      if (wins > best.wins + epsilon ||
          (Math.abs(wins - best.wins) <= epsilon && cost < best.cost - epsilon)) {
        best = { guess: move.guess, wins, cost };
        if (wins >= total - epsilon && cost <= 2 * total - weights[favorite(mask)] + epsilon) break;
      }
    }
    return best;
  }

  function solve(mask: number, left: number): Value {
    const cached = memo[left].get(mask);
    if (cached) return cached;
    const total = mass(mask);
    const top = favorite(mask);
    if (left === 1 || (mask & (mask - 1)) === 0) {
      return { guess: candidates[top], wins: weights[top], cost: total };
    }
    if (simple) {
      const result = solveFamily(mask, left, total);
      memo[left].set(mask, result);
      return result;
    }

    const epsilon = total * 1e-12;
    let best: Value = { guess: '', wins: -1, cost: Infinity };
    for (const move of moves) {
      const hit = mass(move.hit & mask);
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
          if (sub) bound += mass(sub) - weights[favorite(sub)];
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
          wins += weights[favorite(sub)];
          cost += mass(sub);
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
    score: Math.min(1, result.wins / mass(full)),
    expectedAttempts: result.cost / mass(full),
  };
}
