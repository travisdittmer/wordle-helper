import test from 'node:test';
import assert from 'node:assert/strict';
import data from '../../data/openings.json';
import { adaptiveOpening, bookMoves } from './openings';
import { legalGuesses, puzzleCandidates } from './vocabulary';
import { feedbackCode } from './feedback';
import { recommend } from './engine';

const curated = puzzleCandidates(new Map());
const legal = new Set(legalGuesses);

test('the book covers all unsolved curated branches and contains only legal suggestions', () => {
  for (const [opener, entries] of Object.entries(data)) {
    assert.ok(legal.has(opener));
    const patterns = new Set(curated.filter(w => w !== opener).map(w => feedbackCode(opener, w)));
    assert.deepEqual(new Set(Object.keys(entries).map(Number)), patterns);
    for (const moves of Object.values(entries) as string[][]) {
      assert.ok(moves.length > 0 && moves.length <= 12);
      assert.equal(new Set(moves).size, moves.length);
      assert.ok(moves.every(m => legal.has(m) && m !== opener));
    }
  }
});

test('book lookup depends only on the actual opening and observed feedback', () => {
  assert.deepEqual(bookMoves('slate', 'goofy'), bookMoves('slate', 'corny'));
  assert.ok(bookMoves('slate', 'goofy').length);
  assert.deepEqual(bookMoves('slate', 'slate'), []);
  assert.deepEqual(bookMoves('adieu', 'goofy'), []);
  const candidates = curated.slice(0, 16);
  const board = { candidates, weights: candidates.map(() => 1), allowedGuesses: candidates, turnsLeft: 5 };
  const strategy = { midgame: 'balanced', book: true } as const;
  assert.deepEqual(recommend({ ...board, firstGuess: 'adieu', strategy }),
    recommend({ ...board, strategy: { ...strategy, book: false } }));
});

test('the adaptive opener responds to prior changes and respects the available dictionary', () => {
  for (const target of ['slate', 'raise']) {
    const weights = curated.map(w => w === target ? 100000 : 1);
    assert.equal(adaptiveOpening(curated, weights, legalGuesses), target);
  }
  assert.equal(adaptiveOpening(['apple'], [1], ['apple']), undefined);
});
