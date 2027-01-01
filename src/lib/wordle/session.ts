import { initialDraft, type Draft } from './draft';
import { applyFeedback, type Board } from './engine';
import { isValidPattern } from './feedback';
import { gameStatus, MAX_GUESSES } from './game';

export const SESSION_KEY = 'wordle-helper:session:v1';

// Only clues and the in-progress edit belong in storage. Replay them against
// today's vocabulary to rebuild the undo stack and discard obsolete results.
export function restoreSession(raw: string | null, day: number, initial: Board) {
  const empty = { boards: [] as Board[], draft: initialDraft };
  if (!raw) return empty;
  try {
    const saved = JSON.parse(raw);
    if (saved?.day !== day || !Array.isArray(saved.history) || saved.history.length > MAX_GUESSES) return empty;
    const boards: Board[] = [];
    let board = initial;
    for (const { guess, pattern } of saved.history) {
      if (gameStatus(board.history) !== 'playing' || !initial.broad.includes(guess) ||
          typeof pattern !== 'string' || !isValidPattern(pattern)) return empty;
      board = applyFeedback(board, { guess, pattern });
      if (!board.candidates.length) return empty;
      boards.push(board);
    }
    const draft: Draft = saved.draft;
    if (gameStatus(board.history) !== 'playing' || !draft?.edited ||
        typeof draft.guess !== 'string' || !/^[a-z]{0,5}$/.test(draft.guess) ||
        !Array.isArray(draft.tiles) || draft.tiles.length !== 5 ||
        !draft.tiles.every(t => t === 'B' || t === 'Y' || t === 'G')) {
      return { boards, draft: initialDraft };
    }
    return { boards, draft };
  } catch {
    return empty;
  }
}

// Replay from the correction onward. Never discard conflicting guesses silently.
export function reviseGuess(initial: Board, boards: Board[], index: number, row: Board['history'][number]) {
  const history = boards.at(-1)?.history;
  if (!history?.[index] || !initial.broad.includes(row.guess)) return null;
  const revised = boards.slice(0, index);
  const conflicts: number[] = [];
  let board = revised.at(-1) ?? initial;
  for (let i = index; i < history.length; i++) {
    if (gameStatus(board.history) !== 'playing') {
      conflicts.push(i);
      continue;
    }
    const next = applyFeedback(board, i === index ? row : history[i]);
    if (!next.candidates.length) {
      if (i === index) return null;
      conflicts.push(i);
      continue;
    }
    revised.push(next);
    board = next;
  }
  return { boards: revised, conflicts };
}
