import assert from 'node:assert/strict';
import test from 'node:test';
import { BLEND_THRESHOLD, boardWeights, chooseCandidateSet } from './engine';
import { FIXED_WEIGHT_CONFIG } from './weights';

test('a zero rare-word multiplier falls back to uniform weights only when necessary', () => {
  const config = { ...FIXED_WEIGHT_CONFIG, nonCanonicalPenalty: 0 };
  const pool = new Set(['fight']);
  assert.deepEqual(boardWeights(['fight', 'wight'], new Map(), pool, 0, config), [1, 0]);
  assert.deepEqual(boardWeights(['might', 'wight'], new Map(), pool, 0, config), [1, 1]);
});

test('chooseCandidateSet falls back to broad list when canonical is empty', () => {
  const res1 = chooseCandidateSet([], ['mooch']);
  assert.deepEqual(res1.next, ['mooch']);
  assert.ok(res1.warning);
});

test('chooseCandidateSet blends broad candidates when canonical is small', () => {
  // Single canonical candidate — blends in extra broad candidates
  const res = chooseCandidateSet(['pooch'], ['pooch', 'mooch']);
  assert.deepEqual(res.next, ['pooch', 'mooch']);
  assert.equal(res.warning, null);

  // When canonical equals broad, no extra to blend
  const res2 = chooseCandidateSet(['mooch', 'pooch'], ['mooch', 'pooch']);
  assert.deepEqual(res2.next, ['mooch', 'pooch']);
  assert.equal(res2.warning, null);
});

test('chooseCandidateSet does not blend when canonical exceeds threshold', () => {
  // Build canonical list larger than BLEND_THRESHOLD
  const canonical = Array.from({ length: BLEND_THRESHOLD + 1 }, (_, i) => `word${i}`);
  const broad = [...canonical, 'extra1', 'extra2'];

  const res = chooseCandidateSet(canonical, broad);
  assert.deepEqual(res.next, canonical);
  assert.equal(res.warning, null);
});
