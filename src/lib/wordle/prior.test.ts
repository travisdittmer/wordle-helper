import assert from 'node:assert/strict';
import test from 'node:test';
import { fitPrior, familiarityWeight } from './prior';
import { ANSWERS_BY_DATE } from './answersByDate';
import { applyFeedback, createBoard, puzzleWeights } from './engine';
import { countsBefore } from './history';
import { legalGuesses, puzzleCandidates } from './vocabulary';
import { feedbackPattern } from './feedback';
import { FIXED_WEIGHT_CONFIG } from './weights';

const model = { name: 'mixture', model: 'mixture-v1' } as const;
const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-10, a + ' vs ' + b);

test('each group gets its own budget, independent of group size', () => {
  const curated = new Set(['great', 'raise', 'cigar']);
  const history = ['cigar', 'mooch', 'cigar'];
  const words = [...curated, 'mooch', 'tares'];
  const p = fitPrior(history, curated, words);
  const q = fitPrior(history, curated, [...words, 'clout', 'oasis']);
  near(p.get('tares')!, 2 / 23);
  near(p.get('tares')!, q.get('tares')! + q.get('clout')! + q.get('oasis')!);
  near(p.get('great')!, q.get('great')!);
  near(p.get('cigar')! + p.get('mooch')!, 1.5 / 23);
  near([...p.values()].reduce((a, b) => a + b), 1);
});

test('cold start and single-group boards remain normalized with positive support', () => {
  for (const history of [[], ['raise', 'adieu']]) {
    for (const words of [['raise'], ['raise', 'adieu'], legalGuesses]) {
      const p = fitPrior(history, new Set(['raise']), words);
      near([...p.values()].reduce((a, b) => a + b), 1);
      assert.ok([...p.values()].every(v => v > 0 && Number.isFinite(v)));
    }
  }
  assert.ok(familiarityWeight('raise', true) > familiarityWeight('zzzzz', true));
});

test('repeats use the first appearance, including those outside the trailing window', () => {
  const history = ANSWERS_BY_DATE.slice(0, 150);
  const pool = new Set([...history, 'zzzzz']);
  const words = ['zzzzz', history[0], history[149]];
  const original = fitPrior(history, pool, words);
  assert.ok(original.get(history[0])! > original.get(history[149])!);
  const after = fitPrior([...history, history[0]], pool, words);
  near(original.get('zzzzz')! - after.get('zzzzz')!, 1 / 139);
});

test('feedback preserves prior odds across groups and excludes the current answer from history', () => {
  const day = 1735;
  const past = countsBefore(day);
  const pool = puzzleCandidates(past);
  const weight = puzzleWeights(past, pool, legalGuesses, day, model);
  const pair = ['oasis', 'cigar'];
  const before = weight(legalGuesses);
  const after = weight(pair);
  assert.deepEqual(after, pair.map(word => before[legalGuesses.indexOf(word)]));
  const expected = fitPrior(ANSWERS_BY_DATE.slice(0, day), new Set(puzzleCandidates(new Map())), legalGuesses);
  near(after[0], expected.get('oasis')!);
  near(after[1], expected.get('cigar')!);
  assert.ok(!past.has('oasis'));
});

test('wide search keeps every consistent word after the first clue', () => {
  const pool = puzzleCandidates(new Map());
  const initial = createBoard(pool, legalGuesses);
  const row = { guess: 'raise', pattern: feedbackPattern('raise', 'mooch') };
  const fixed = applyFeedback(createBoard(pool, legalGuesses, FIXED_WEIGHT_CONFIG), row);
  const wide = applyFeedback(initial, row);
  assert.ok(!fixed.candidates.includes('mooch'));
  assert.ok(wide.candidates.includes('mooch'));
  assert.deepEqual(new Set(wide.candidates), new Set(wide.broad));
});

test('new calibrations normalize even during long repeat streaks and keep unseen answers possible', () => {
  const words = ['raise', 'slate', 'cigar', 'mooch'];
  for (const calibration of ['editorial', 'frequency', 'blended', 'learned', 'debuts', 'adaptive-strength'] as const) {
    for (const history of [[], Array<string>(600).fill('raise'), ANSWERS_BY_DATE.slice(0, 1800)]) {
      const prior = fitPrior(history, new Set(words.slice(0, 3)), words, calibration);
      near([...prior.values()].reduce((sum, p) => sum + p, 0), 1);
      assert.ok([...prior.values()].every(p => Number.isFinite(p) && p > 0));
    }
  }
});

test('learning redistributes probability only within the intended group', () => {
  const history = ANSWERS_BY_DATE.slice(0, 1800);
  const curated = new Set(puzzleCandidates(new Map()));
  const seen = new Set(history);
  const original = fitPrior(history, curated, legalGuesses, 'blended');
  for (const mode of ['learned', 'debuts', 'adaptive-strength'] as const) {
    const adjusted = fitPrior(history, curated, legalGuesses, mode);
    let change = 0, delta = 0;
    for (const [word, weight] of original) {
      const diff = adjusted.get(word)! - weight;
      if (seen.has(word) || curated.has(word) === (mode === 'debuts')) assert.equal(diff, 0);
      change += Math.abs(diff);
      delta += diff;
    }
    assert.ok(change > 0);
    near(delta, 0);
  }
});

test('each calibration conditions on exactly the available history prefix', () => {
  const day = 1750;
  const past = countsBefore(day);
  const pool = puzzleCandidates(past);
  const curated = new Set(puzzleCandidates(new Map()));
  for (const calibration of ['editorial', 'frequency', 'blended', 'learned', 'debuts', 'adaptive-strength'] as const) {
    const expected = fitPrior(ANSWERS_BY_DATE.slice(0, day), curated, legalGuesses, calibration);
    const weights = puzzleWeights(past, pool, legalGuesses, day, { ...model, calibration });
    const survivors = [ANSWERS_BY_DATE[day], 'slate', 'apple', 'mooch'];
    assert.deepEqual(weights(survivors), survivors.map(word => expected.get(word)));
  }
});
