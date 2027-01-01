import { NON_CANONICAL_ANSWERS } from '../wordlists';
import type { Pattern } from './feedback';
import { gameStatus, MAX_GUESSES } from './game';
import { puzzleDate } from './history';
import { ANSWERS_BY_DATE } from './answersByDate';
import { fitPrior } from './prior';
import { filterCandidatesByFeedback } from './solver';
import { canExpand, exactEndgame, EXACT_LIMIT } from './endgame';
import { searchMidgame } from './search';
import { adaptiveOpening, bookMoves } from './openings';
import { bestNextGuessHeuristic, scoreGuessWeightedEntropy } from './solver_fast';
import { computeWeights, DEFAULT_WEIGHT_CONFIG, FIXED_WEIGHT_CONFIG, type FixedWeightConfig, type SearchConfig, type WeightConfig } from './weights';

type Row = { guess: string; pattern: Pattern };

export interface Board {
  canonical: string[];
  broad: string[];
  candidates: string[];
  history: Row[];
  warning: string | null;
  blendThreshold: number;
}

export function createBoard(
  canonical: readonly string[],
  allowed: readonly string[],
  config: WeightConfig = DEFAULT_WEIGHT_CONFIG,
): Board {
  const candidates = [...canonical];
  const blendThreshold = config.model === 'mixture-v1' && config.coverage === 'after-first'
    ? Infinity : BLEND_THRESHOLD;
  return { canonical: candidates, broad: [...allowed], candidates, history: [], warning: null, blendThreshold };
}

/** When canonical candidates fall to this count or below, blend in broad candidates. */
export const BLEND_THRESHOLD = 20;

export function chooseCandidateSet(
  nextCanonical: string[],
  nextBroad: string[],
  threshold = BLEND_THRESHOLD,
): { next: string[]; warning: string | null } {
  if (nextCanonical.length === 0 && nextBroad.length > 0) {
    return {
      next: nextBroad,
      warning: 'Only words outside the usual answer pool fit. Check the tile colors if that seems unexpected.',
    };
  }

  // When canonical candidates are few, blend in broad candidates so the solver
  // can distinguish non-canonical possibilities. NYT occasionally picks answers
  // from outside the curated ~2,300 answer pool (e.g., CAROM, MOOCH).
  // Keep main-pool words first to preserve stable tie breaking.
  if (nextCanonical.length > 0 && nextCanonical.length <= threshold) {
    const canonicalSet = new Set(nextCanonical);
    const extra = nextBroad.filter(w => !canonicalSet.has(w));
    if (extra.length > 0) {
      return {
        next: [...nextCanonical, ...extra],
        warning: null,
      };
    }
  }

  return { next: nextCanonical, warning: null };
}

export function applyFeedback(board: Board, row: Row): Board {
  if (gameStatus(board.history) !== 'playing') throw new Error('This game is over.');
  // Keep the two pools independent even after rare words join the search.
  const canonical = filterCandidatesByFeedback({ candidates: board.canonical, ...row });
  const broad = filterCandidatesByFeedback({ candidates: board.broad, ...row });
  const { next, warning } = chooseCandidateSet(canonical, broad, board.blendThreshold);
  return { canonical, broad, candidates: next, warning, blendThreshold: board.blendThreshold, history: [...board.history, row] };
}

/** Fix the model for the puzzle, then condition only by selecting survivors. */
export function puzzleWeights(
  past: Map<string, number>,
  mainPool: readonly string[],
  allowed: readonly string[],
  day: number,
  config: WeightConfig = DEFAULT_WEIGHT_CONFIG,
) {
  if (config.model === 'mixture-v1') {
    const history = ANSWERS_BY_DATE.slice(0, Math.max(0, day));
    // Remove historical additions before classifying their first appearances.
    const curated = new Set(mainPool.filter(word => !NON_CANONICAL_ANSWERS.has(word) || !past.has(word)));
    const prior = fitPrior(history, curated, allowed, config.calibration);
    return (words: readonly string[]) => words.map(word => {
      const weight = prior.get(word);
      if (weight === undefined) throw new Error('Candidate outside the legal guess list.');
      return weight;
    });
  }
  const pool = new Set(mainPool);
  return (words: readonly string[]) => boardWeights(words, past, pool, day, config);
}

export function boardWeights(
  candidates: readonly string[],
  pastCounts: Map<string, number>,
  canonicalSet: ReadonlySet<string>,
  puzzleIndex: number,
  config: FixedWeightConfig = FIXED_WEIGHT_CONFIG,
) {
  const weights = computeWeights(candidates, pastCounts, config, canonicalSet, puzzleDate(puzzleIndex));
  if (weights.some(w => !Number.isFinite(w) || w < 0)) throw new Error('Invalid candidate weight.');
  // A benchmark can set a multiplier to zero. If feedback eliminates every
  // positive-weight word, treat the surviving words as equally likely.
  return weights.some(w => w > 0) ? weights : candidates.map(() => 1);
}

export function recommend(options: {
  candidates: readonly string[];
  allowedGuesses: readonly string[];
  weights: readonly number[];
  turnsLeft: number;
  quick?: boolean;
  strategy?: SearchConfig;
  firstGuess?: string;
}) {
  const { turnsLeft, quick, strategy = DEFAULT_WEIGHT_CONFIG, firstGuess, ...input } = options;
  if (!Number.isInteger(turnsLeft) || turnsLeft < 1 || turnsLeft > MAX_GUESSES) {
    throw new Error('Invalid number of turns remaining.');
  }
  const { candidates, weights, allowedGuesses } = input;
  if (candidates.length > EXACT_LIMIT && turnsLeft > 2) {
    // With three turns left the exact win-first objective sometimes passes
    // over a near-certain hit to protect very unlikely branches.
    if (strategy.expanded && (strategy.expanded !== 'early' || turnsLeft >= 4)
        && canExpand(candidates, turnsLeft)) {
      return exactEndgame(candidates, weights, allowedGuesses, turnsLeft);
    }
    let guess: string | undefined;
    if (turnsLeft === MAX_GUESSES) {
      if (strategy.adaptive) guess = adaptiveOpening(candidates, weights, allowedGuesses);
      if (!guess && strategy.opener && allowedGuesses.includes(strategy.opener)) guess = strategy.opener;
    } else if (turnsLeft < MAX_GUESSES && strategy.midgame && !quick) {
      const suggestions = strategy.book && turnsLeft === 5 && firstGuess
        ? bookMoves(firstGuess, candidates[0]) : undefined;
      guess = searchMidgame(candidates, weights, allowedGuesses, turnsLeft, strategy.midgame,
        { suggestions, families: strategy.families });
    }
    if (guess) return { guess, score: scoreGuessWeightedEntropy(guess, candidates, weights) };
  }
  return bestNextGuessHeuristic({
    ...input,
    turnsLeft,
    shortlistSize: quick ? 500 : 2500,
    lookaheadThreshold: quick ? 0 : 200,
  });
}
