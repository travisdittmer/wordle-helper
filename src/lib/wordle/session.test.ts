import test from 'node:test';
import assert from 'node:assert/strict';
import { applyFeedback, createBoard } from './engine';
import { restoreSession, reviseGuess } from './session';
import { initialDraft } from './draft';

const words = ['crane', 'raise', 'slate'];
const initial = createBoard(words, words);
const history = [{ guess: 'crane', pattern: 'BYYBG' }];
const draft = { guess: 'rai', tiles: ['B', 'G', 'B', 'Y', 'B'], edited: true };
const raw = JSON.stringify({ history, draft, day: 10 });

test('resume a partial edit and rebuild the previous boards for undo', () => {
  const saved = restoreSession(raw, 10, initial);
  assert.deepEqual(saved.draft, draft);
  assert.deepEqual(saved.boards[0].history, history);
  assert.deepEqual(saved.boards[0].candidates, ['raise']);
});

test('ignore an expired puzzle, invalid JSON or impossible clues', () => {
  for (const value of [raw, '{', raw.replace('BYYBG', 'BBBBB').replace('10', '11')]) {
    assert.deepEqual(restoreSession(value, 11, initial), { boards: [], draft: initialDraft });
  }
});

test('restore a solved game without activating its draft', () => {
  const saved = restoreSession(raw.replace('BYYBG', 'GGGGG'), 10, initial);
  assert.equal(saved.boards[0].history[0].pattern, 'GGGGG');
  assert.deepEqual(saved.draft, initialDraft);
});

test('a correction replays compatible guesses and preserves the original stack', () => {
  const first = applyFeedback(initial, { guess: 'crane', pattern: 'BYYBG' });
  const win = applyFeedback(first, { guess: 'raise', pattern: 'GGGGG' });
  const stack = [first, win];
  const fixed = reviseGuess(initial, stack, 0, { guess: 'slate', pattern: 'YBYBG' });
  assert.deepEqual(fixed?.boards[1].history.map(r => r.guess), ['slate', 'raise']);
  assert.equal(win.history[0].guess, 'crane');
  assert.equal(reviseGuess(initial, stack, 0, { guess: 'crane', pattern: 'BBBBB' }), null);
  assert.equal(reviseGuess(initial, stack, 1, { guess: 'slate', pattern: 'GGGGG' }), null);
  assert.equal(reviseGuess(initial, stack, 0, { guess: 'raise', pattern: 'GGGGG' })?.boards.length, 1);
  assert.equal(reviseGuess(initial, stack, 0, { guess: 'crane', pattern: 'BBGBG' })?.boards.length, 1);
});

test('a later compatible clue survives an intervening conflict', () => {
  const words = ['raise', 'slate', 'crane', 'bumpy'];
  const start = createBoard(words, words);
  const one = applyFeedback(start, { guess: 'crane', pattern: 'BYYBG' });
  const two = applyFeedback(one, { guess: 'slate', pattern: 'YBYBG' });
  const three = applyFeedback(two, { guess: 'bumpy', pattern: 'BBBBB' });
  const result = reviseGuess(start, [one, two, three], 0, { guess: 'crane', pattern: 'BBGBG' });
  assert.deepEqual(result?.conflicts, [1]);
  assert.deepEqual(result?.boards.at(-1)?.history.map(r => r.guess), ['crane', 'bumpy']);
});
