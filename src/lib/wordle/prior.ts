import familiarity from '../../data/familiarity.json';
import zipf from '../../data/zipf.json';
import { learnDebuts, learnFamiliarity, learnPreferences } from './editorial';
import type { Calibration } from './weights';

const bands: Readonly<Record<string, number>> = familiarity;
const frequencies: Readonly<Record<string, number>> = zipf;
const WINDOW = 120;

// Fixed bands from the development period, without word-specific exceptions.
// Columns: absent, 1–2, 3–10, 11–50, 51–200, 201–1000, and 1001+ occurrences.
// Relative likelihood within a group. A very common word in dialogue needn't
// be the most likely puzzle answer, especially outside the curated list.
const COMMON = [0.32, 0.4, 0.76, 0.92, 1.05, 1.18, 1.45];
const RARE = [0.014, 0.35, 1.2, 1.8, 1.6, 1, 0.75];

export function familiarityWeight(word: string, rare: boolean) {
  const band = bands[word] ?? 0;
  if (!rare) return COMMON[Math.abs(band)];
  const namePenalty = band < 0 ? 0.35 : 1;
  // Most regular plurals and verb inflections make poor answer candidates.
  const inflected = word.endsWith('s') && !/(ss|us|is|as|os)$/.test(word);
  return RARE[Math.abs(band)] * namePenalty * (inflected ? 0.04 : 1);
}

/**
 * Fit one distribution before any clues. The caller supplies only answers
 * strictly before the puzzle. The main pool includes all previously seen
 * words, so the frozen set is used to identify historical rare debuts.
 */
export function fitPrior(
  history: readonly string[],
  curated: ReadonlySet<string>,
  allowed: readonly string[],
  calibration?: Calibration,
): Map<string, number> {
  if (calibration === 'adaptive-strength') {
    return learnFamiliarity(history, curated, fitPrior(history, curated, allowed, 'blended'), COMMON);
  }
  if (calibration === 'debuts') {
    return learnDebuts(history, curated, fitPrior(history, curated, allowed, 'blended'));
  }
  if (calibration === 'learned') {
    const prior = fitPrior(history, curated, allowed, 'blended');
    return history.length < 500 ? prior : learnPreferences(history, curated, prior);
  }
  if (calibration === 'blended') {
    // Retain the original prior while gathering evidence, then average the
    // two calibrations so a single language corpus cannot dominate the odds.
    if (history.length < 500) return fitPrior(history, curated, allowed);
    const firstModel = fitPrior(history, curated, allowed, 'editorial');
    const secondModel = fitPrior(history, curated, allowed, 'frequency');
    for (const w of allowed) firstModel.set(w, (firstModel.get(w)! + secondModel.get(w)!) / 2);
    return firstModel;
  }
  const editorial = !!calibration;
  const frequency = calibration === 'frequency';
  const yesterday = history.at(-1);
  const initials = new Set(history.slice(-14).map(w => w[0]));
  const first = new Map<string, number>();
  const counts = new Map<string, number>();
  let repeats = 0, debuts = 0, lastRepeat = -1;
  for (let i = 0; i < history.length; i++) {
    const word = history[i];
    if (first.has(word)) lastRepeat = i;
    if (i >= history.length - WINDOW) {
      if (first.has(word)) repeats++;
      else if (!curated.has(word)) debuts++;
    }
    if (!first.has(word)) first.set(word, i);
    counts.set(word, (counts.get(word) ?? 0) + 1);
  }

  // Smooth the recent group frequencies with 20 pseudo-observations.
  // Leave some support for a policy change even after a long dry spell.
  const denom = Math.min(history.length, WINDOW) + 20;
  const elapsed = history.length - lastRepeat;
  const repeatFactor = frequency && lastRepeat >= 0
    ? elapsed <= 4 ? 0.3 : elapsed >= 8 ? 1.45 : 0.85 : 1;
  const rareRate = (debuts + (editorial ? 0.25 : 1)) / denom;
  const repeatRate = Math.min(0.99 * (1 - rareRate), repeatFactor * (repeats + (editorial ? 0.05 : 0.5)) / denom);
  const rates = [1 - repeatRate - rareRate, repeatRate, rareRate];
  const totals = [0, 0, 0];
  const group = new Uint8Array(allowed.length);
  const raw = new Float64Array(allowed.length);
  for (let i = 0; i < allowed.length; i++) {
    const word = allowed[i];
    const index = first.get(word);
    const z = (frequencies[word] ?? 0) / 4;
    if (index !== undefined) {
      group[i] = 1;
      // Give older answers a head start, with a floor for more recent words.
      const ageRank = index / history.length;
      const ageWeight = editorial ? 0.025 + 1 / (1 + (ageRank / 0.11) ** 5) : 0.12 + Math.exp(-10 * ageRank);
      raw[i] = ageWeight * (counts.get(word)! > 1 ? 0.1 : 1);
    } else {
      group[i] = curated.has(word) ? 0 : 2;
      raw[i] = familiarityWeight(word, group[i] === 2);
      if (editorial && group[i] === 0) {
        // Earlier puzzles show weaker familiarity effects. Keep a soft preference
        // and apply the editorial variety adjustments only after the warm-up.
        if (history.length < 500) raw[i] = frequency ? raw[i] ** 0.2 : Math.sqrt(raw[i]);
        else {
          const vowels = new Set(word.replace(/[^aeiou]/g, '')).size;
          const variety = 0.15 * (vowels - 2) + 0.095 * (new Set(word).size - 4);
          const initial = word[0] === yesterday?.[0] ? 0.52 : initials.has(word[0]) ? 0.1 : 0;
          const ending = (word[4] === yesterday?.[4] ? 0.32 : 0) + (word[4] === 'y' ? 0.16 : 0);
          raw[i] = raw[i] ** 1.1 * Math.exp(variety - initial - ending);
          if (frequency) {
            const common = Math.max(-1.7, Math.min(1.8, z - 3.25));
            raw[i] *= Math.exp(0.38 * common) / raw[i] ** 0.35;
            if (/(ed|ing)$/.test(word)) raw[i] *= 0.5;
          }
        }
      } else if (frequency && group[i] === 2) {
        const familiar = z < 1.25 ? 0.015 : z < 2 ? 0.3 : z < 2.5 ? 1 : z < 3 ? 2.5 : 3;
        const inflection = /(ed|ing|s)$/.test(word) && !/(ss|us|is|as|os)$/.test(word);
        raw[i] = familiar * Math.sqrt(raw[i]) * (inflection ? 0.07 : 1);
      }
    }
    totals[group[i]] += raw[i];
  }
  // Redistribute the mass of empty groups proportionally, e.g. on day zero.
  const available = rates.reduce((sum, r, g) => sum + (totals[g] ? r : 0), 0);
  const prior = new Map<string, number>();
  for (let i = 0; i < allowed.length; i++) {
    const g = group[i];
    prior.set(allowed[i], raw[i] / totals[g] * rates[g] / available);
  }
  return prior;
}
