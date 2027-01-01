import assert from 'node:assert/strict';
import test from 'node:test';
import { feedbackPattern } from './feedback';
import { exactEndgame, EXPANDED_LIMIT } from './endgame';
import { applyFeedback, boardWeights, createBoard, recommend } from './engine';
import { countsBefore, puzzleIndex } from './history';
import { legalGuesses, puzzleCandidates } from './vocabulary';

// Independent reference for tiny games: enumerate all legal sequences directly,
// including repeats and uninformative guesses. Use no pruning or bit masks.
function exhaustive(
  answers: string[], guesses: string[], mass: Map<string, number>, turns: number,
): { won: number; attempts: number; moves: string[] } {
  if (!turns) return { won: 0, attempts: 0, moves: [] };
  let best = { won: -1, attempts: Infinity, moves: [] as string[] };
  for (const guess of guesses) {
    const branches = new Map<string, string[]>();
    let won = 0;
    let attempts = 0;
    for (const answer of answers) {
      const w = mass.get(answer)!;
      attempts += w;
      if (guess === answer) won += w;
      else {
        const pattern = feedbackPattern(guess, answer);
        branches.set(pattern, [...(branches.get(pattern) ?? []), answer]);
      }
    }
    for (const branch of branches.values()) {
      const next = exhaustive(branch, guesses, mass, turns - 1);
      won += next.won;
      attempts += next.attempts;
    }
    if (won > best.won || (won === best.won && attempts < best.attempts)) {
      best = { won, attempts, moves: [guess] };
    } else if (won === best.won && attempts === best.attempts) best.moves.push(guess);
  }
  return best;
}

test('finite-horizon decisions match exhaustive play for traps, duplicate letters and unequal priors', () => {
  for (const [candidates, probes] of [
    [['sight', 'might', 'light', 'fight', 'right', 'night'], ['slime', 'frond']],
    [['alloy', 'aloof', 'allow', 'loyal', 'alley'], ['hello', 'leafy']],
    [['fight', 'light', 'might', 'right', 'wight', 'hight'], ['howff']],
  ]) {
    const allowedGuesses = [...candidates, ...probes];
    for (const weights of [candidates.map(() => 1), [50, 2, 2, 2, 50, 5].slice(0, candidates.length)]) {
      const total = weights.reduce((sum, w) => sum + w, 0);
      const mass = new Map(candidates.map((word, i) => [word, weights[i]]));
      for (const turnsLeft of [1, 2, 3, 4]) {
        const expected = exhaustive(candidates, allowedGuesses, mass, turnsLeft);
        const result = recommend({ candidates, weights, allowedGuesses, turnsLeft });
        assert.ok(expected.moves.includes(result.guess), JSON.stringify({ expected, result, turnsLeft }));
        assert.ok(Math.abs(result.score - expected.won / total) < 1e-10);
        assert.ok(Math.abs(result.expectedAttempts! - expected.attempts / total) < 1e-10);
      }
    }
  }
});

test('expanded search matches exhaustive play for one-slot and mixed boards', () => {
  const family = legalGuesses.filter(word => word.endsWith('ight'));
  assert.equal(family.length, 15);
  for (const candidates of [family, [...family, 'bills', 'pills', 'sills', 'cigar', 'aloof', 'allow', 'alley']]) {
    const allowed = [...candidates, 'bands', 'flirt', 'shiny'];
    const weights = candidates.map((_, i) => (i * 7) % 11 + 1);
    const total = weights.reduce((a, b) => a + b);
    const mass = new Map(candidates.map((word, i) => [word, weights[i]]));
    for (const turns of [1, 2, 3]) {
      const expected = exhaustive(candidates, allowed, mass, turns);
      const result = exactEndgame(candidates, weights, allowed, turns);
      assert.ok(expected.moves.includes(result.guess));
      assert.ok(Math.abs(result.score - expected.won / total) < 1e-10);
      assert.ok(Math.abs(result.expectedAttempts - expected.attempts / total) < 1e-10);
    }
  }
  const over = legalGuesses.slice(0, EXPANDED_LIMIT + 1);
  assert.throws(() => exactEndgame(over, over.map(() => 1), over, 4), /Invalid endgame/);
});

test('NIGHT trap searches all legal probes, then chooses a viable last guess', () => {
  const day = 1756;
  const past = countsBefore(day);
  const pool = puzzleCandidates(past);
  let board = createBoard(pool, legalGuesses);
  function best() {
    const weights = boardWeights(board.candidates, past, new Set(pool), day);
    return recommend({ candidates: board.candidates, weights, allowedGuesses: legalGuesses, turnsLeft: 6 - board.history.length });
  }
  board = applyFeedback(board, { guess: 'night', pattern: 'BGGGG' });
  assert.equal(board.candidates.length, 14);
  const first = best();
  assert.equal(first.guess, 'tawaf');
  assert.ok(Math.abs(first.expectedAttempts! - 2.2842105263) < 1e-8);
  for (const guess of ['light', 'might', 'right', 'sight']) {
    board = applyFeedback(board, { guess, pattern: 'BGGGG' });
  }
  assert.ok(['fight', 'tight', 'wight'].includes(best().guess));
  board = applyFeedback(board, { guess: 'whift', pattern: 'BYYYG' });
  assert.deepEqual(board.candidates, ['fight']);
  assert.throws(best, /turns/);
  assert.throws(() => applyFeedback(board, { guess: 'fight', pattern: 'GGGGG' }), /over/);
});

test('a new rare answer enters the main pool only after its puzzle day', () => {
  const day = puzzleIndex(new Date(2026, 2, 20, 0, 1));
  assert.equal(day, 1735);
  const past = countsBefore(day);
  const pool = puzzleCandidates(past);
  assert.ok(!pool.includes('oasis'));
  assert.ok(puzzleCandidates(countsBefore(day + 1)).includes('oasis'));
  const board = applyFeedback(createBoard(pool, legalGuesses), {
    guess: 'raise', pattern: feedbackPattern('raise', 'oasis'),
  });
  assert.ok(!board.canonical.includes('oasis'));
  const weights = boardWeights(board.candidates, past, new Set(pool), day);
  assert.equal(weights[board.candidates.indexOf('oasis')], 0.1);
});
