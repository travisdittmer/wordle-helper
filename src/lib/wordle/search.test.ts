import assert from 'node:assert/strict';
import test from 'node:test';
import { recommend } from './engine';
import { feedbackCode, feedbackPattern } from './feedback';
import { cacheReplayPatterns, searchMidgame } from './search';

const family = ['night', 'sight', 'fight', 'light', 'tight', 'might', 'right'];
const probes = ['flirt', 'snort', 'frost', 'slate', 'sting'];
const candidates = [...family, 'abbey', 'cigar', 'rebut', 'array', 'shout', 'adieu', 'gully', 'belch'];
const allowedGuesses = [...candidates, ...probes];
const board = { candidates, allowedGuesses, weights: candidates.map(() => 1) };

test('numeric feedback agrees with readable clues including repeated letters', () => {
  for (const guess of allowedGuesses) {
    for (const answer of allowedGuesses) {
      // Independent two-pass reference. Reserve green matches before yellows.
      const letters = [...answer];
      const pattern: string[] = [...guess].map((letter, i) => {
        if (letter !== answer[i]) return 'B';
        letters[i] = '';
        return 'G';
      });
      for (let i = 0; i < guess.length; i++) {
        if (pattern[i] === 'G') continue;
        const j = letters.indexOf(guess[i]);
        if (j !== -1) {
          letters[j] = '';
          pattern[i] = 'Y';
        }
      }
      assert.equal(feedbackPattern(guess, answer), pattern.join(''));
      const code = pattern.reduce((n, c) => 3 * n + 'BYG'.indexOf(c), 0);
      assert.equal(feedbackCode(guess, answer), code);
    }
  }
  assert.equal(feedbackPattern('array', 'abbey'), 'GBBBG');
  assert.equal(feedbackCode('abbey', 'abbey'), 242);
});

test('the opening applies only on an eligible board and falls back when unavailable', () => {
  assert.equal(recommend({ ...board, turnsLeft: 6 }).guess, 'slate');
  const reduced = { ...board, allowedGuesses: candidates, turnsLeft: 6 };
  assert.deepEqual(recommend(reduced), recommend({ ...reduced, strategy: {} }));
  const small = { candidates: family, allowedGuesses, weights: family.map(() => 1) };
  for (const turnsLeft of [6, 5, 3]) {
    assert.deepEqual(recommend({ ...small, turnsLeft }), recommend({ ...small, turnsLeft, strategy: {} }));
  }
  for (const turnsLeft of [1, 2]) {
    assert.deepEqual(recommend({ ...board, turnsLeft }), recommend({ ...board, turnsLeft, strategy: {} }));
  }
});

test('the full midgame searches continuations and the quick benchmark retains its approximation', () => {
  for (const turnsLeft of [3, 4, 5]) {
    const result = recommend({ ...board, turnsLeft });
    assert.equal(result.guess, searchMidgame(candidates, board.weights, allowedGuesses, turnsLeft, 'selective'));
    assert.ok(Number.isFinite(result.score));
    assert.ok(!('expectedAttempts' in result));
    assert.deepEqual(recommend({ ...board, turnsLeft, quick: true }),
      recommend({ ...board, turnsLeft, quick: true, strategy: {} }));
  }
});

test('feedback caching preserves changes in relative odds, turn budget and dictionary order', () => {
  const words = [...family, ...probes];
  const uniform = family.map(() => 1);
  const favorite = family.map((_, i) => i ? 1 : 200);
  const play = (weights: number[], turns: number, dictionary = words) =>
    searchMidgame(family, weights, dictionary, turns, 'balanced');
  const probe = play(uniform, 5);
  assert.ok(probes.includes(probe));
  cacheReplayPatterns(words);
  assert.equal(play(uniform, 5), probe);
  assert.equal(play(favorite, 5), 'night');
  assert.ok(probes.includes(play(favorite, 3)));
  assert.equal(play(favorite, 5, [...words].reverse()), 'night');
  assert.equal(play(uniform, 5), probe);
});

test('the search rejects invalid boards, and handles a single positive weight', () => {
  const play = (words: string[], weights: number[], turns = 4) =>
    searchMidgame(words, weights, allowedGuesses, turns, 'balanced');
  assert.equal(play(['cigar', 'gully'], [0, 1]), 'gully');
  assert.throws(() => play(['cigar'], []));
  assert.throws(() => play(['cigar'], [1], 2));
  assert.throws(() => play(['cigar', 'cigar'], [1, 1]));
  assert.throws(() => play(['apple'], [1]));
  for (const weight of [0, -1, Infinity, NaN]) assert.throws(() => play(['cigar'], [weight]));
});
