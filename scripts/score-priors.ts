import { parseArgs } from 'node:util';
import { pathToFileURL } from 'node:url';
import { ANSWERS_BY_DATE } from '../src/lib/wordle/answersByDate';
import { countsBefore } from '../src/lib/wordle/history';
import { feedbackPattern } from '../src/lib/wordle/feedback';
import { legalGuesses, puzzleCandidates } from '../src/lib/wordle/vocabulary';
import { puzzleWeights, createBoard, applyFeedback } from '../src/lib/wordle/engine';
import { FIXED_WEIGHT_CONFIG } from '../src/lib/wordle/weights';

// Multiclass Brier score and negative log likelihood, with no clipping.
// Report missing answers instead of silently scoring only the easy cases.
export function scoreDistribution(weights: readonly number[], answerIndex: number) {
  const total = weights.reduce((a, b) => a + b, 0);
  if (total <= 0) throw new Error('No probability mass.');
  const p = (weights[answerIndex] ?? 0) / total;
  const sumSq = weights.reduce((a, b) => a + b * b, 0);
  return { bits: -Math.log2(p), brier: 1 - 2 * p + sumSq / (total * total) };
}

type Score = ReturnType<typeof scoreDistribution>;
function report(holdout: number) {
  if (!Number.isInteger(holdout) || holdout < 1 || holdout > ANSWERS_BY_DATE.length) {
    throw new Error('Use --holdout=N with a positive number of available puzzles.');
  }
  const rows = new Map<string, Score[]>();
  for (let i = 0; i < ANSWERS_BY_DATE.length; i++) {
    const past = countsBefore(i);
    const pool = puzzleCandidates(past);
    const answer = ANSWERS_BY_DATE[i];
    const models = [
      puzzleWeights(past, pool, legalGuesses, i, FIXED_WEIGHT_CONFIG),
      puzzleWeights(past, pool, legalGuesses, i, { name: 'mixture', model: 'mixture-v1' }),
      puzzleWeights(past, pool, legalGuesses, i, { name: 'editorial', model: 'mixture-v1', calibration: 'editorial' }),
      puzzleWeights(past, pool, legalGuesses, i, { name: 'frequency', model: 'mixture-v1', calibration: 'frequency' }),
      puzzleWeights(past, pool, legalGuesses, i, { name: 'blended', model: 'mixture-v1', calibration: 'blended' }),
    ];
    const scopes = ['All'];
    if (i >= ANSWERS_BY_DATE.length - holdout) scopes.push('Last ' + holdout);
    function record(label: string, words: string[]) {
      const j = words.indexOf(answer);
      for (const [m, weight] of models.entries()) {
        const scores = scoreDistribution(weight(words), j);
        for (const scope of scopes) {
          const key = '| ' + scope + ' | ' + label + ' | ' + ['Fixed', 'Mixture', 'Editorial', 'Frequency', 'Blended'][m];
          if (!rows.has(key)) rows.set(key, []);
          rows.get(key)!.push(scores);
        }
      }
    }
    // Evaluate both distributions over the same full vocabulary, independent
    // of search shortlisting. Also check the actual boards after fixed clues.
    record('All legal words', legalGuesses);
    let board = createBoard(pool, legalGuesses, FIXED_WEIGHT_CONFIG);
    for (const guess of ['raise', 'clout']) {
      if (guess === answer) break;
      board = applyFeedback(board, { guess, pattern: feedbackPattern(guess, answer) });
      const label = guess === 'raise' ? 'RAISE' : 'RAISE + CLOUT';
      record(label, board.candidates);
      record(label + ' (wide)', board.broad);
    }
  }
  console.log('## Probability checks\n');
  console.log('| Puzzles | Evidence | Model | N | Misses | Log loss in bits (covered) | Brier (all) |');
  console.log('|---|---|---|---:|---:|---:|---:|');
  for (const [label, scores] of rows) {
    const covered = scores.filter(s => Number.isFinite(s.bits));
    const bits = covered.reduce((a, s) => a + s.bits, 0) / covered.length;
    const brier = scores.reduce((a, s) => a + s.brier, 0) / scores.length;
    console.log(label + ' | ' + scores.length + ' | ' + (scores.length - covered.length) +
      ' | ' + bits.toFixed(4) + ' | ' + brier.toFixed(6) + ' |');
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { values } = parseArgs({ options: { holdout: { type: 'string', default: '200' } } });
  report(Number(values.holdout));
}
