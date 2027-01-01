import assert from 'node:assert/strict';
import test from 'node:test';
import { DEFAULT_WEIGHT_CONFIG } from '../src/lib/wordle/weights';
import { compareRuns, comparisonMarkdown } from './compare-runs';
import type { GameResult } from './benchmark-types';

function game(gameIndex: number, guessCount: number, solved = true): GameResult {
  return {
    gameIndex, guessCount, solved,
    answer: 'cigar',
    guesses: Array(guessCount).fill('raise'),
    pastAnswersKnown: gameIndex,
    answerWasPastReuse: gameIndex > 1688,
  };
}

function run(...games: GameResult[]) {
  return { config: DEFAULT_WEIGHT_CONFIG, games, quick: false };
}

test('paired comparison distinguishes a six-guess win from a loss and sorts before slicing', () => {
  const a = run(game(1689, 6, false), game(1687, 3), game(1688, 5));
  const b = run(game(1687, 4), game(1688, 5), game(1689, 6));
  const [all, before, recent, era, repeats] = compareRuns(a, b, 1);
  assert.deepEqual([all.better, all.tied, all.worse, all.saved], [1, 1, 1, 0]);
  assert.equal(all.baseline.failed, 1);
  assert.equal(all.challenger.failed, 0);
  assert.equal(all.baseline.averageGuesses, 5);
  assert.equal(before.saved, -1);
  assert.equal(recent.saved, 1);
  assert.equal(era.n, 2);
  assert.equal(repeats.n, 1);
  assert.match(comparisonMarkdown(a, b, 1), /All \| A \| 3 \| 66.67% \| 1 \| 5.000 \| 33.33% \| 1 \| 0/);
});

test('paired intervals are repeatable and exact for constant per-puzzle savings', () => {
  const a = run(game(1, 3), game(2, 6), game(3, 5));
  const b = run(game(1, 2), game(2, 5), game(3, 4));
  assert.deepEqual(compareRuns(a, b)[0].interval, [1, 1]);
  const c = run(game(1, 2), game(2, 6), game(3, 6));
  assert.deepEqual(compareRuns(a, c)[0].interval, compareRuns(a, c)[0].interval);
});

test('mismatched, invalid or duplicate puzzles are rejected before applying a holdout', () => {
  const a = run(game(0, 3), game(1, 4));
  assert.throws(() => compareRuns(a, run()), /nonempty/);
  assert.throws(() => compareRuns({ ...a, corpusHash: 'a' }, { ...a, corpusHash: 'b' }), /corpus/);
  assert.throws(() => compareRuns(a, run(game(1, 4))), /counts differ/);
  assert.throws(() => compareRuns(a, run(game(1, 4), game(1, 4))), /Duplicate/);
  assert.throws(() => compareRuns(a, run(game(2, 4), game(1, 4))), /cohorts/);
  assert.throws(() => compareRuns(a, run({ ...game(0, 3), answer: 'rebut' }, game(1, 4)), 1), /cohorts/);
  assert.throws(() => compareRuns(a, run(game(0, 7), game(1, 4))), /Invalid/);
  assert.throws(() => compareRuns(a, { ...a, quick: true }), /two full/);
  for (const n of [0, 1.5, 3, NaN]) assert.throws(() => compareRuns(a, a, n), /holdout/);
});
