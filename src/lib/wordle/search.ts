import { feedbackCode } from './feedback';

const GREEN = 242;
const UNSEEN = 255;
const CACHE_BYTES = 32 * 1024 * 1024;
const SCREEN_LIMIT = 200;
// Only feedback is reusable across games. Never cache probabilities or moves.
const replayColumns = new WeakMap<readonly string[], Map<string, Uint8Array>>();
/** Offline simulations may reuse all dictionary columns between games. */
export function cacheReplayPatterns(dictionary: readonly string[]) {
  replayColumns.set(dictionary, new Map());
}

type Answer = { weight: number; index: number; patterns?: Uint8Array };
type Move = { index: number; value: number };
type Outcome = { cost: number; failed: number };

// A one-letter family such as _IGHT can waste several guesses when each
// candidate tests only its own initial. Look for legal probes that test
// several alternatives. Score the actual colors to handle repeated letters.
function familyProbes(answers: Answer[], allowed: readonly string[], focused: boolean) {
  const threshold = focused ? answers.reduce((sum, a) => sum + a.weight, 0) * 0.08 : 0;
  // At most 24 letters remain after the two most likely family members.
  if (answers.length < 3 || (focused && answers[2].weight * 24 < threshold)) return [];
  const byFrame = new Map<string, Answer[]>();
  for (const answer of answers.slice(0, SCREEN_LIMIT)) {
    const word = allowed[answer.index];
    for (let i = 0; i < 5; i++) {
      const frame = word.slice(0, i) + '_' + word.slice(i + 1);
      const group = byFrame.get(frame);
      if (group) group.push(answer);
      else byFrame.set(frame, [answer]);
    }
  }
  // Prioritize weight beyond the two easiest hits in each family.
  const families = [...byFrame.values()].filter(group => group.length >= 3)
    .map(group => ({ group, risk: group.slice(2).reduce((sum, a) => sum + a.weight, 0) }))
    .filter(({ risk }) => risk >= threshold)
    .sort((a, b) => b.risk - a.risk).slice(0, 4);
  const probes = new Set<number>();
  for (const { group } of families) {
    for (const m of shortlist(group, allowed.keys(), 8, 2, allowed)) probes.add(m.index);
  }
  return [...probes];
}

// Outside the screen we only visit a fraction of all guess/answer pairs.
function patternFor(answer: Answer, index: number, allowed: readonly string[]) {
  const column = answer.patterns;
  if (column && column[index] !== UNSEEN) return column[index];
  const code = feedbackCode(allowed[index], allowed[answer.index]);
  if (column) column[index] = code;
  return code;
}

function split(answers: Answer[], index: number, allowed: readonly string[]) {
  const groups = new Map<number, Answer[]>();
  for (const answer of answers) {
    const pattern = patternFor(answer, index, allowed);
    if (pattern === GREEN) continue;
    const bucket = groups.get(pattern);
    if (bucket) bucket.push(answer);
    else groups.set(pattern, [answer]);
  }
  return groups;
}

/**
 * Rank moves by the mass that needs a third guess, minus immediate hits.
 * In a miss bucket the highest-weight answer can win on the next turn.
 * Penalize large collisions further to keep difficult families in view.
 * Answers arrive in descending weight order, so the first is the favorite.
 */
function shortlist(answers: Answer[], moves: Iterable<number>, width: number, left: number, allowed: readonly string[]) {
  const seen = new Int32Array(243);
  const first = new Float64Array(243);
  const mass = new Float64Array(243);
  const best: Move[] = [];
  let iteration = 0;
  for (const index of moves) {
    iteration++;
    let value = 0, groups = 0;
    for (let i = 0; i < answers.length; i++) {
      const a = answers[i];
      const p = patternFor(a, index, allowed);
      if (seen[p] !== iteration) {
        seen[p] = iteration;
        mass[p] = first[p] = a.weight;
        groups++;
        if (p === GREEN) value -= a.weight;
      } else {
        value += a.weight * (1 + (left > 2 ? 0.045 * Math.min(10, mass[p] / first[p] - 1) : 0));
        mass[p] += a.weight;
      }
    }
    if (groups === 1 || (best.length === width && value >= best[width - 1].value)) continue;
    // A candidate may also be a probe. Count it once toward the branch budget.
    if (best.some(move => move.index === index)) continue;
    let j = best.length;
    while (j && best[j - 1].value > value) j--;
    best.splice(j, 0, { index, value });
    if (best.length > width) best.pop();
  }
  return best;
}

/** Bounded, probability-weighted search over actual follow-up guesses.
 * The first level screens all guesses. Deeper levels include every candidate,
 * promising parent moves and deterministic probes spread across the dictionary.
 * Simulated continuations are estimates, never displayed as exact forecasts.
 */
export function searchMidgame(
  candidates: readonly string[],
  weights: readonly number[],
  allowed: readonly string[],
  turns: number,
  policy: 'rollout' | 'balanced' | 'selective' = 'rollout',
  options: {
    /** Offline opening-book construction searches substantially wider. */
    build?: (ranked: string[]) => void;
    suggestions?: readonly string[];
    families?: boolean | 'focused';
  } = {},
) {
  if (candidates.length !== weights.length || !candidates.length || !allowed.length ||
      !Number.isInteger(turns) || turns < 3 || turns > 5) throw new Error('Invalid midgame state.');
  const indices = new Map(allowed.map((w, i) => [w, i]));
  if (candidates.some(word => !indices.has(word))) throw new Error('Illegal answer in midgame.');
  if (new Set(candidates).size !== candidates.length) throw new Error('Duplicate midgame candidates.');
  if (weights.some(w => !Number.isFinite(w) || w < 0) || !weights.some(w => w > 0)) {
    throw new Error('Invalid midgame weights.');
  }
  const answers: Answer[] = candidates.map((word, i) => ({
    weight: weights[i], index: indices.get(word)!,
  })).filter(a => a.weight > 0).sort((a, b) => b.weight - a.weight);
  if (answers.length === 1) return allowed[answers[0].index];
  const cache = replayColumns.get(allowed);
  const limit = cache ? answers.length : Math.floor(CACHE_BYTES / allowed.length);
  for (const a of answers.slice(0, limit)) {
    const word = allowed[a.index];
    a.patterns = cache?.get(word) ?? new Uint8Array(allowed.length).fill(UNSEEN);
    cache?.set(word, a.patterns);
  }
  // Bound the screening cost for low-probability tails. The rollout below
  // always visits the full distribution, including rare and repeated answers.
  const root = shortlist(answers.slice(0, SCREEN_LIMIT), allowed.keys(), options.build ? 160 : 24, turns, allowed);
  const splitters = options.families ? familyProbes(answers, allowed, options.families === 'focused') : [];
  if (splitters.length) {
    // Some splitters are too specialized for the current turn but become
    // useful after a miss. Keep the rest available to simulated follow-ups.
    for (const m of shortlist(answers, splitters, 4, turns, allowed)) {
      if (!root.some(move => move.index === m.index)) root.push(m);
    }
  }
  for (const word of options.suggestions ?? []) {
    const index = indices.get(word);
    if (index !== undefined && !root.some(m => m.index === index) &&
        split(answers, index, allowed).size > 1) root.push({ index, value: 0 });
  }
  if (policy !== 'rollout') {
    for (const a of answers.slice(0, 8)) {
      if (!root.some(m => m.index === a.index)) root.push({ index: a.index, value: 0 });
    }
  }
  const probes = root.map(m => m.index);
  probes.push(...splitters);
  const step = Math.max(1, Math.floor(allowed.length / (options.build ? 384 : 96)));
  for (let i = 0; i < allowed.length; i += step) probes.push(i);

  function evaluate(group: Answer[], left: number, move: number, depth: number): Outcome {
    let cost = 0, failed = 0;
    for (const a of group) cost += a.weight;
    for (const branch of split(group, move, allowed).values()) {
      const next = continuation(branch, left - 1, depth + 1);
      cost += next.cost;
      failed += next.failed;
    }
    return { cost, failed };
  }

  function better(a: Outcome, b: Outcome) {
    if (policy === 'selective') {
      // Re-plan after real feedback. Avoid spending a turn on a tiny simulated
      // risk unless there is very little time to recover.
      const penalty = turns === 3 ? 24 : 3;
      return a.cost + penalty * a.failed < b.cost + penalty * b.failed - 1e-14;
    }
    if (policy === 'balanced' && turns >= 4) {
      // A tiny tail can dominate a rollout with imperfect follow-up choices.
      // Price a simulated loss at six extra guesses early in the game.
      return a.cost + 6 * a.failed < b.cost + 6 * b.failed - 1e-14;
    }
    const delta = a.failed - b.failed;
    return delta < -1e-14 || (Math.abs(delta) < 1e-14 && a.cost < b.cost - 1e-14);
  }

  function continuation(group: Answer[], left: number, depth: number): Outcome {
    const top = group[0].weight;
    if (group.length === 1) return { cost: top, failed: 0 };
    if (left === 1) {
      const cost = group.reduce((s, a) => s + a.weight, 0);
      return { cost, failed: cost - top };
    }
    if (group.length === 2) return { cost: top + 2 * group[1].weight, failed: 0 };
    const moves = group.map(a => a.index);
    moves.push(...probes);
    const width = options.build ? (depth === 1 ? 8 : 2) : (depth === 1 ? 3 : 1);
    const choices = shortlist(group, moves, width, left, allowed);
    let best: Outcome = { cost: Infinity, failed: Infinity };
    for (const { index } of choices) {
      const v = evaluate(group, left, index, depth);
      if (better(v, best)) best = v;
    }
    return best;
  }

  let chosen = root[0].index;
  const ranked: { word: string; cost: number }[] = [];
  let best: Outcome = { cost: Infinity, failed: Infinity };
  for (const { index } of root) {
    const value = evaluate(answers, turns, index, 0);
    if (options.build) ranked.push({ word: allowed[index], cost: value.cost + 6 * value.failed });
    if (better(value, best)) {
      best = value;
      chosen = index;
    }
  }
  options.build?.(ranked.sort((a, b) => a.cost - b.cost).map(m => m.word));
  return allowed[chosen];
}
