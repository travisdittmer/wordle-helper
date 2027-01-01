import assert from 'node:assert/strict';
import test from 'node:test';
import { playGame } from './benchmark-engine';
import { legalGuesses as allowedGuesses, puzzleCandidates } from '../src/lib/wordle/vocabulary';
import { countsBefore } from '../src/lib/wordle/history';
import { DEFAULT_WEIGHT_CONFIG, FIXED_WEIGHT_CONFIG, type WeightConfig } from '../src/lib/wordle/weights';
import milestoneOne from '../benchmark/configs/milestone-1.json';
import wide from '../benchmark/configs/wide.json';
import balanced from '../benchmark/configs/balanced-slate.json';
import milestoneThree from '../benchmark/configs/milestone-3.json';
import blended from '../benchmark/configs/blended-adaptive.json';
import milestoneFour from '../benchmark/configs/milestone-4.json';
import selected from '../benchmark/configs/exact-early.json';
import production from '../benchmark/configs/production.json';

const allCandidates = puzzleCandidates(new Map());

const defaultConfig = {
  name: 'test',
  pastAnswer: { usedOnce: 0.04, usedTwice: 0.01 },
  frequencyWeightRange: [0.2, 1.0] as [number, number],
  seasonalBoostEnabled: true,
};

test('production matches the app and earlier milestones remain reproducible', () => {
  assert.deepEqual(production, DEFAULT_WEIGHT_CONFIG);
  assert.deepEqual({ ...selected, name: production.name }, production);
  assert.deepEqual({ ...blended, name: milestoneFour.name }, milestoneFour);
  assert.deepEqual({ ...balanced, name: milestoneThree.name }, milestoneThree);
  assert.deepEqual({ ...wide, name: milestoneThree.name, opener: 'slate', midgame: 'balanced' }, milestoneThree);
  assert.deepEqual(milestoneOne, FIXED_WEIGHT_CONFIG);
});

test('milestone 3 preserves the repeated-letter fix and production adapts the opener', () => {
  // A duplicate probe in the follow-up shortlist used to push GOOFY to turn six.
  const pastCounts = countsBefore(1222);
  const input = {
    gameIndex: 1222,
    answer: 'goofy',
    pastCounts,
    allCandidates: puzzleCandidates(pastCounts),
    allowedGuesses,
  };
  const game = playGame({ ...input, config: milestoneThree as WeightConfig });
  assert.deepEqual(game.guesses, ['slate', 'cornu', 'woody', 'goofy']);
  assert.ok(game.solved);
  const live = playGame({ ...input, config: DEFAULT_WEIGHT_CONFIG });
  assert.deepEqual(live.guesses, ['tarse', 'bound', 'pilch', 'goofy']);
});

test('seasonal benchmark uses each historical puzzle date', () => {
  const game = {
    answer: 'ghost',
    pastCounts: new Map(),
    allCandidates: ['ghost', 'holly'],
    allowedGuesses: ['ghost', 'holly'],
    config: { ...FIXED_WEIGHT_CONFIG, seasonalBoostEnabled: true },
  };
  // 2021-10-31 and 2021-12-25, counting from puzzle zero on 2021-06-19.
  assert.equal(playGame({ ...game, gameIndex: 134 }).guesses[0], 'ghost');
  assert.equal(playGame({ ...game, gameIndex: 189 }).guesses[0], 'holly');
});

test('full benchmark adds a broad answer after feedback and applies its relative weight', () => {
  // NIGHT is initially much more likely than the previously played LIGHT.
  // BGGGG leaves LIGHT (0.04) and newly blended FIGHT (0.1 by default).
  const game = {
    answer: 'fight',
    gameIndex: 1,
    pastCounts: new Map([['light', 1]]),
    allCandidates: ['night', 'light'],
    allowedGuesses: ['night', 'light', 'fight'],
  };
  const result = playGame({ ...game, config: FIXED_WEIGHT_CONFIG });
  assert.deepEqual(result.guesses, ['night', 'fight']);
  assert.equal(result.solved, true);

  const conservative = playGame({
    ...game,
    config: { ...FIXED_WEIGHT_CONFIG, nonCanonicalPenalty: 0.01 },
  });
  assert.deepEqual(conservative.guesses, ['night', 'light', 'fight']);
  assert.equal(conservative.solved, true);
});

test('playGame solves CIGAR (game #0) with no past answers', () => {
  const result = playGame({
    answer: 'cigar',
    gameIndex: 0,
    pastCounts: new Map(),
    allCandidates,
    allowedGuesses,
    config: defaultConfig,
    quick: true,
  });
  assert.equal(result.solved, true);
  assert.ok(result.guessCount >= 1 && result.guessCount <= 6);
  assert.equal(result.guesses.length, result.guessCount);
  assert.equal(result.guesses[result.guessCount - 1], 'cigar');
  assert.equal(result.answer, 'cigar');
  assert.equal(result.pastAnswersKnown, 0);
  assert.equal(result.answerWasPastReuse, false);
});

test('playGame marks reused answer correctly', () => {
  const pastCounts = new Map([['cigar', 1], ['rebut', 1]]);
  const result = playGame({
    answer: 'cigar',
    gameIndex: 100,
    pastCounts,
    allCandidates,
    allowedGuesses,
    config: defaultConfig,
    quick: true,
  });
  assert.equal(result.answerWasPastReuse, true);
  assert.equal(result.pastAnswersKnown, 2);
});

test('a lone remaining answer after six misses still counts as a loss', () => {
  // With no probes, every miss in this family rules out just one answer.
  const family = ['night', 'sight', 'fight', 'light', 'tight', 'might', 'right'];
  const games = family.map(answer => playGame({
    answer,
    gameIndex: 0,
    pastCounts: new Map(),
    allCandidates: family,
    allowedGuesses: family,
    config: DEFAULT_WEIGHT_CONFIG,
  }));
  const losses = games.filter(g => !g.solved);
  assert.equal(losses.length, 1);
  assert.equal(losses[0].guessCount, 6);
  assert.ok(!losses[0].guesses.includes(losses[0].answer));
  assert.ok(games.some(g => g.solved && g.guessCount === 6));
});
