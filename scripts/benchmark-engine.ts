import { feedbackPattern } from '../src/lib/wordle/feedback';
import { gameStatus, turnsLeft } from '../src/lib/wordle/game';
import { applyFeedback, puzzleWeights, createBoard, recommend } from '../src/lib/wordle/engine';
import type { WeightConfig, GameResult } from './benchmark-types';

export function playGame(opts: {
  answer: string;
  gameIndex: number;
  pastCounts: Map<string, number>;
  allCandidates: readonly string[];
  allowedGuesses: readonly string[];
  config: WeightConfig;
  quick?: boolean;
}): GameResult {
  const { answer, gameIndex, pastCounts, allCandidates, allowedGuesses, config, quick } = opts;

  const weightsFor = puzzleWeights(pastCounts, allCandidates, allowedGuesses, gameIndex, config);
  let board = createBoard(allCandidates, allowedGuesses, config);
  const answerWasPastReuse = (pastCounts.get(answer) ?? 0) > 0;

  while (gameStatus(board.history) === 'playing' && board.candidates.length > 0) {
    const { candidates, history } = board;
    const weights = weightsFor(candidates);
    const { guess } = recommend({
      candidates,
      weights,
      allowedGuesses,
      turnsLeft: turnsLeft(history),
      quick,
      strategy: config,
      firstGuess: history[0]?.guess,
    });

    board = applyFeedback(board, { guess, pattern: feedbackPattern(guess, answer) });
  }

  const guesses = board.history.map(row => row.guess);
  return {
    gameIndex,
    answer,
    guesses,
    guessCount: guesses.length,
    solved: gameStatus(board.history) === 'won',
    pastAnswersKnown: pastCounts.size,
    answerWasPastReuse,
  };
}
