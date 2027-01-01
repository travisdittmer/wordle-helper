/**
 * Historical fixed-weight model for benchmark comparisons.
 *
 * Weights are the product of four factors:
 * - Past-answer weight: reduced for words already used as Wordle answers
 * - Frequency weight: commonality proxy based on bigram/unigram scoring
 * - Vocabulary penalty for words outside the dated answer pool
 * - Seasonal boost: small multiplier for thematically relevant words
 *
 * Each factor is controlled by FixedWeightConfig.
 */

import { pastAnswerWeight } from './history';
import { frequencyWeights } from './wordFrequency';
import { seasonalBoosts } from './seasonalBoost';

export type SearchConfig = {
  midgame?: 'rollout' | 'balanced' | 'selective';
  opener?: string;
  adaptive?: boolean;
  book?: boolean;
  expanded?: boolean | 'early';
  families?: boolean | 'focused';
};
export type Calibration = 'editorial' | 'frequency' | 'blended' | 'learned' | 'debuts' | 'adaptive-strength';
export type WeightConfig = (FixedWeightConfig | {
  name: string;
  model: 'mixture-v1';
  coverage?: 'after-first';
  calibration?: Calibration;
}) & SearchConfig;

export interface FixedWeightConfig {
  model?: 'fixed';
  name: string;
  pastAnswer: {
    usedOnce: number;
    usedTwice: number;
  };
  frequencyWeightRange: [number, number];
  seasonalBoostEnabled: boolean;
  /** Weight multiplier for words outside the curated answer pool (0–1). */
  nonCanonicalPenalty?: number;
}

/**
 * Milestone 1 used answer history and vocabulary membership.
 */
export const FIXED_WEIGHT_CONFIG: FixedWeightConfig = {
  name: 'milestone-1',
  pastAnswer: {
    usedOnce: 0.04,
    usedTwice: 0.01,
  },
  frequencyWeightRange: [1.0, 1.0],
  seasonalBoostEnabled: false,
  nonCanonicalPenalty: 0.1,
};

export const DEFAULT_WEIGHT_CONFIG: WeightConfig = {
  name: 'production',
  model: 'mixture-v1',
  coverage: 'after-first',
  midgame: 'selective',
  opener: 'slate',
  adaptive: true,
  book: true,
  calibration: 'blended',
  expanded: 'early',
};

export function computeWeights(
  candidates: readonly string[],
  pastCounts: Map<string, number>,
  config: FixedWeightConfig = FIXED_WEIGHT_CONFIG,
  canonicalSet?: ReadonlySet<string>,
  date = new Date(),
): number[] {
  const [minFreq, maxFreq] = config.frequencyWeightRange;
  const freqW = minFreq === maxFreq ? null : frequencyWeights(candidates);
  const seasonal = config.seasonalBoostEnabled ? seasonalBoosts(candidates, date) : null;
  const ncPenalty = config.nonCanonicalPenalty ?? 1;

  return candidates.map((word, i) => {
    const useCount = pastCounts.get(word) ?? 0;
    const pastFactor = pastAnswerWeight(useCount, config.pastAnswer);

    // Remap frequency weight to config range
    const rawFreq = freqW?.[i] ?? 0.2;
    // frequencyWeights() maps to [0.2, 1.0] — see wordFrequency.ts
    const normalizedFreq = (rawFreq - 0.2) / 0.8; // 0..1
    const freq = minFreq + normalizedFreq * (maxFreq - minFreq);

    // Non-canonical words (not in curated answer pool) get a reduced weight.
    const canonicalFactor = canonicalSet && !canonicalSet.has(word) ? ncPenalty : 1;

    return pastFactor * freq * (seasonal?.[i] ?? 1) * canonicalFactor;
  });
}
