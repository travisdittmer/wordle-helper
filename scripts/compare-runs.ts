import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { computeSummary } from './benchmark-stats';
import type { BenchmarkResult, GameResult } from './benchmark-types';

type Run = Pick<BenchmarkResult, 'config' | 'games' | 'quick' | 'corpusHash'>;
type Pair = { baseline: GameResult; challenger: GameResult };

const BOOTSTRAP_SAMPLES = 10_000;
const SEED = 20260923;

function orderedGames(run: Run) {
  if (!Array.isArray(run.games) || !run.games.length) throw new Error('Expected a nonempty result file.');
  const games = [...run.games].sort((a, b) => a.gameIndex - b.gameIndex);
  for (const [i, game] of games.entries()) {
    if (!Number.isSafeInteger(game.gameIndex) || game.gameIndex < 0 || !/^[a-z]{5}$/.test(game.answer)
        || typeof game.solved !== 'boolean' || !Number.isInteger(game.guessCount)
        || game.guessCount < 1 || game.guessCount > 6) {
      throw new Error(`Invalid result at puzzle #${game.gameIndex}.`);
    }
    if (games[i - 1]?.gameIndex === game.gameIndex) throw new Error(`Duplicate puzzle #${game.gameIndex}.`);
  }
  return games;
}

function pairGames(a: Run, b: Run): Pair[] {
  if (a.corpusHash && b.corpusHash && a.corpusHash !== b.corpusHash) throw new Error('Different corpus hashes.');
  if (a.quick !== b.quick) throw new Error('Compare two full runs or two quick runs.');
  const first = orderedGames(a);
  const second = orderedGames(b);
  if (first.length !== second.length) throw new Error('Puzzle counts differ.');
  return first.map((baseline, i) => {
    const challenger = second[i];
    if (baseline.gameIndex !== challenger.gameIndex || baseline.answer !== challenger.answer
        || baseline.answerWasPastReuse !== challenger.answerWasPastReuse) {
      throw new Error(`Puzzle cohorts differ at #${baseline.gameIndex}.`);
    }
    return { baseline, challenger };
  });
}

// Resample paired score differences so the same puzzle is drawn for both runs.
function bootstrap(deltas: number[]) {
  let state = SEED;
  const means = new Float64Array(BOOTSTRAP_SAMPLES);
  for (let i = 0; i < means.length; i++) {
    let total = 0;
    for (let j = 0; j < deltas.length; j++) {
      // xorshift32
      state ^= state << 13;
      state ^= state >>> 17;
      state ^= state << 5;
      total += deltas[Math.floor((state >>> 0) / 2 ** 32 * deltas.length)];
    }
    means[i] = total / deltas.length;
  }
  means.sort();
  return [means[Math.floor(0.025 * means.length)], means[Math.ceil(0.975 * means.length) - 1]];
}

function cost(game: GameResult) {
  return game.solved ? game.guessCount : 7;
}

function summarize(label: string, pairs: Pair[]) {
  const deltas = pairs.map(({ baseline, challenger }) => cost(baseline) - cost(challenger));
  const saved = deltas.reduce((sum, d) => sum + d, 0);
  const better = deltas.filter(d => d > 0).length;
  const worse = deltas.filter(d => d < 0).length;
  return {
    label, n: pairs.length, saved, better, tied: pairs.length - better - worse, worse,
    interval: bootstrap(deltas),
    baseline: computeSummary(pairs.map(p => p.baseline)),
    challenger: computeSummary(pairs.map(p => p.challenger)),
  };
}

export function compareRuns(a: Run, b: Run, holdout?: number) {
  const pairs = pairGames(a, b);
  const sections = [summarize('All', pairs)];
  if (holdout !== undefined) {
    if (!Number.isSafeInteger(holdout) || holdout < 1 || holdout > pairs.length) {
      throw new Error('Use --holdout=N with a positive number of available puzzles.');
    }
    if (holdout < pairs.length) sections.push(summarize('Before holdout', pairs.slice(0, -holdout)));
    sections.push(summarize(`Last ${holdout} (from #${pairs[pairs.length - holdout].baseline.gameIndex})`, pairs.slice(-holdout)));
  }
  // The same era boundary used in benchmark-stats.ts.
  const era = pairs.filter(p => p.baseline.gameIndex >= 1688);
  const repeats = pairs.filter(p => p.baseline.answerWasPastReuse);
  if (era.length) sections.push(summarize('From #1688', era));
  if (repeats.length) sections.push(summarize('Repeated answers', repeats));
  return sections;
}

export function comparisonMarkdown(a: Run, b: Run, holdout?: number) {
  const sections = compareRuns(a, b, holdout);
  const lines = [
    `## Paired comparison (${a.quick ? 'quick' : 'full'})`,
    '',
    `A is ${a.config.name}. B is ${b.config.name}. Losses count as seven guesses. Groups overlap.`,
    '',
    '| Puzzles | Run | Played | Solved | Losses | Mean | By three | In five | In six |',
    '|---|---|---:|---:|---:|---:|---:|---:|---:|',
  ];
  for (const { label, baseline, challenger, n } of sections) {
    for (const [i, result] of [baseline, challenger].entries()) {
      const d = result.distribution;
      const pct = (count: number) => (100 * count / n).toFixed(2) + '%';
      lines.push(`| ${label} | ${i ? 'B' : 'A'} | ${n} | ${pct(result.solved)} | ${result.failed} | ${result.averageGuesses.toFixed(3)} | ${pct(d[1] + d[2] + d[3])} | ${d[5]} | ${d[6]} |`);
    }
  }
  lines.push('', 'Positive savings favor B. Better, tied and worse count puzzles by B’s score relative to A.', '',
    '| Puzzles | Better | Tied | Worse | Total saved | Saved per game | 95% interval |',
    '|---|---:|---:|---:|---:|---:|---:|');
  for (const { label, better, tied, worse, saved, n, interval } of sections) {
    lines.push(`| ${label} | ${better} | ${tied} | ${worse} | ${saved} | ${(saved / n).toFixed(4)} | ${interval.map(x => x.toFixed(4)).join(' to ')} |`);
  }
  lines.push('', `Paired percentile bootstrap with ${BOOTSTRAP_SAMPLES} draws and seed ${SEED}. Intervals treat puzzles as independent and measure uncertainty in mean savings within each sample.`);
  return lines.join('\n');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { positionals, values } = parseArgs({ allowPositionals: true, options: { holdout: { type: 'string' } } });
  if (positionals.length !== 2) throw new Error('Usage: tsx scripts/compare-runs.ts baseline.json challenger.json [--holdout=200]');
  const [a, b] = positionals.map(file => JSON.parse(readFileSync(file, 'utf8')) as Run);
  console.log(comparisonMarkdown(a, b, values.holdout === undefined ? undefined : Number(values.holdout)));
}
