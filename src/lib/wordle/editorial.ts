import familiarity from '../../data/familiarity.json';
import zipf from '../../data/zipf.json';

const bands: Readonly<Record<string, number>> = familiarity;
const frequencies: Readonly<Record<string, number>> = zipf;
const features = new Map<string, number[]>();

// Disjoint bins within each feature. None identifies a word or an archive index.
function bins(word: string) {
  const cached = features.get(word);
  if (cached) return cached;
  const z = frequencies[word] ?? 0;
  const band = bands[word] ?? 0;
  const distinct = new Set(word).size;
  const vowels = new Set(word.replace(/[^aeiou]/g, '')).size;
  const ids = [
    Math.min(10, Math.floor(z / 2)),
    11 + (band < 0 ? 7 : band),
    19 + distinct,
    25 + vowels,
    31 + Number(/(ed|ing|er|est)$/.test(word)),
    33 + Number(/(.)\1/.test(word)),
    35 + Number(/[jqxz]/.test(word)),
    37 + Number(word.endsWith('y')),
    39 + Number(/^[^aeiou]{2}/.test(word)),
    41 + Number(/^(un|re|de|in|en)/.test(word)),
  ];
  features.set(word, ids);
  return ids;
}

// Estimate preference relative to the options the editor actually had.
// Reconstruct each day's available pool by removing prior answers in order.
// Smooth observed vs expected counts and shrink correlated adjustments.
export function learnPreferences(
  history: readonly string[], curated: ReadonlySet<string>, prior: Map<string, number>,
) {
  const available = new Set(curated);
  const start = Math.max(0, history.length - 420);
  for (let i = 0; i < start; i++) available.delete(history[i]);
  const counts = new Float64Array(43);
  const expected = new Float64Array(43);
  const observed = new Float64Array(43);
  for (const word of available) for (const id of bins(word)) counts[id]++;
  for (let i = start; i < history.length; i++) {
    const word = history[i];
    if (!available.has(word)) continue;
    for (let j = 0; j < counts.length; j++) expected[j] += counts[j] / available.size;
    for (const id of bins(word)) {
      observed[id]++;
      counts[id]--;
    }
    available.delete(word);
  }
  const lift = observed.map((n, i) => Math.log((n + 12) / (expected[i] + 12)));
  return reweight(available, prior, bins, lift, 0.48);
}

// Outside-list debuts are sparse. Pool all earlier first appearances and
// compare them with the blended model's mass on today's remaining vocabulary.
// Use only broad features to avoid fitting individual rare words.
function debutBins(word: string) {
  const band = bands[word] ?? 0;
  const z = frequencies[word] ?? 0;
  return [
    band < 0 ? 0 : band === 0 ? 1 : 2,
    z < 8 ? 3 : z < 12 ? 4 : 5,
    /(ed|ing)$/.test(word) ? 6 : word.endsWith('s') && !/(ss|us|is|as|os)$/.test(word) ? 7 : 8,
  ];
}

export function learnDebuts(
  history: readonly string[], curated: ReadonlySet<string>, prior: Map<string, number>,
) {
  const seen = new Set(history.filter(word => !curated.has(word)));
  if (!seen.size) return prior;
  const available = [...prior.keys()].filter(word => !curated.has(word) && !seen.has(word));
  const expected = new Float64Array(9);
  const observed = new Float64Array(9);
  let total = 0;
  for (const word of seen) for (const id of debutBins(word)) observed[id]++;
  for (const word of available) {
    const p = prior.get(word)!;
    total += p;
    for (const id of debutBins(word)) expected[id] += p;
  }
  if (!total) return prior;
  const lift = observed.map((n, i) => Math.log((n + 4) / (expected[i] * seen.size / total + 4)));
  return reweight(available, prior, debutBins, lift, 0.75);
}

// Learn the strength of the familiarity signal, including periods in which
// editors pick almost uniformly. For each possible exponent, score past
// first picks against the eligible words that remained on that day.
export function learnFamiliarity(
  history: readonly string[], curated: ReadonlySet<string>, prior: Map<string, number>,
  bandWeights: readonly number[],
) {
  const powers = [0, 0.5, 1, 1.5, 2];
  const raw = powers.map(t => bandWeights.map(w => w ** t));
  const band = (w: string) => Math.abs(bands[w] ?? 0);
  const available = new Set(curated);
  const start = Math.max(0, history.length - 180);
  for (let i = 0; i < start; i++) available.delete(history[i]);
  const counts = bandWeights.map(() => 0);
  for (const word of available) counts[band(word)]++;
  const totals = raw.map(row => row.reduce((s, w, i) => s + w * counts[i], 0));
  const scores = powers.map(() => 0);
  for (let i = start; i < history.length; i++) {
    if (!available.delete(history[i])) continue;
    const b = band(history[i]);
    for (let j = 0; j < powers.length; j++) {
      scores[j] += Math.log(raw[j][b] / totals[j]);
      totals[j] -= raw[j][b];
    }
  }
  const best = Math.max(...scores);
  const odds = scores.map(s => Math.exp((s - best) / 2));
  const exponent = powers.reduce((sum, t, i) => sum + t * odds[i], 0) / odds.reduce((a, b) => a + b);
  const adjustment = new Float64Array(bandWeights.map(Math.log));
  // The blended model already includes a roughly linear familiarity term.
  return reweight(available, prior, word => [band(word)], adjustment, exponent - 1);
}

function reweight(
  available: Iterable<string>, prior: Map<string, number>, featuresFor: (word: string) => number[],
  lift: Float64Array, strength: number,
) {
  let budget = 0, adjusted = 0;
  for (const word of available) {
    const base = prior.get(word);
    if (!base) continue;
    let logLift = 0;
    for (const id of featuresFor(word)) logLift += lift[id];
    const weight = base * Math.exp(strength * logLift);
    prior.set(word, weight);
    budget += base;
    adjusted += weight;
  }
  // Preserve the total probability assigned to this group.
  if (adjusted > 0) for (const word of available) {
    const weight = prior.get(word);
    if (weight) prior.set(word, weight * budget / adjusted);
  }
  return prior;
}
