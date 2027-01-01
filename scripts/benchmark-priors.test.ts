import assert from 'node:assert/strict';
import test from 'node:test';
import { scoreDistribution } from './score-priors';

test('probability scoring normalizes weights, penalizes misses and reports infinite log loss', () => {
  assert.deepEqual(scoreDistribution([2, 2], 1), {bits: 1, brier: 0.5});
  assert.deepEqual(scoreDistribution([2, 2], -1), {bits: Infinity, brier: 1.5});
  assert.equal(scoreDistribution([1, 0], 0).brier, 0);
  assert.throws(() => scoreDistribution([0, 0], 0));
});
