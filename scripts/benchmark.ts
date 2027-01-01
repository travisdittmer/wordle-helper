import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { execSync } from 'node:child_process';
import { ANSWERS_BY_DATE } from '../src/lib/wordle/answersByDate';
import { countsBefore } from '../src/lib/wordle/history';
import { DEFAULT_WEIGHT_CONFIG } from '../src/lib/wordle/weights';
import { legalGuesses, puzzleCandidates } from '../src/lib/wordle/vocabulary';
import { cacheReplayPatterns } from '../src/lib/wordle/search';
import { playGame } from './benchmark-engine';
import { computeSummary } from './benchmark-stats';
import type { WeightConfig, GameResult, BenchmarkResult } from './benchmark-types';

const root = process.cwd();
const resultsDir = path.join(root, 'benchmark', 'results');

function loadConfig(configPath: string): WeightConfig {
  const raw = fs.readFileSync(configPath, 'utf8');
  const config = JSON.parse(raw) as WeightConfig;
  if (!/^[a-z0-9_-]+$/i.test(config.name)) throw new Error('Invalid config name.');
  if (config.opener !== undefined && !legalGuesses.includes(config.opener)) throw new Error('Invalid opening guess.');
  if (config.expanded !== undefined && typeof config.expanded !== 'boolean' && config.expanded !== 'early') throw new Error('Invalid exact search policy.');
  if (config.families !== undefined && typeof config.families !== 'boolean' && config.families !== 'focused') throw new Error('Invalid family search policy.');
  for (const flag of [config.adaptive, config.book]) {
    if (flag !== undefined && typeof flag !== 'boolean') throw new Error('Invalid opening policy.');
  }
  if (config.midgame !== undefined && !['rollout', 'balanced', 'selective'].includes(config.midgame)) throw new Error('Unknown midgame policy.');
  if (config.model === 'mixture-v1') {
    if (config.calibration !== undefined && !['editorial', 'frequency', 'blended', 'learned', 'debuts', 'adaptive-strength'].includes(config.calibration)) throw new Error('Unknown prior calibration.');
    if (config.coverage !== undefined && config.coverage !== 'after-first') throw new Error('Unknown coverage.');
  } else if ((config.model && config.model !== 'fixed') || !config.pastAnswer || !config.frequencyWeightRange) {
    throw new Error('Unknown or incomplete weight configuration.');
  }
  return config;
}

function formatTimestamp(): string {
  const d = new Date();
  return d.toISOString().replace(/:/g, '-').replace(/\.\d+Z$/, '');
}

function getGitCommit(): string {
  try {
    const commit = execSync('git rev-parse --short HEAD', { encoding: 'utf8' }).trim();
    const changes = execSync('git status --porcelain -- src scripts benchmark/configs', { encoding: 'utf8' });
    return changes.trim() ? commit + '-dirty' : commit;
  } catch {
    return 'unknown';
  }
}

type Job = { start: number; stop: number; step: number; config: WeightConfig; quick: boolean };

function replay({ start, stop, step, config, quick }: Job, record: (game: GameResult) => void) {
  if (config.midgame && stop - start > 50 * step) cacheReplayPatterns(legalGuesses);
  for (let i = start; i < stop; i += step) {
    const pastCounts = countsBefore(i);
    record(playGame({
      answer: ANSWERS_BY_DATE[i], gameIndex: i, pastCounts,
      allCandidates: puzzleCandidates(pastCounts),
      allowedGuesses: legalGuesses, config, quick,
    }));
  }
}

function runWorker(job: Job, record: (game: GameResult) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const worker = new Worker("require('tsx/cjs'); require(" + JSON.stringify(__filename) + ")", {
      eval: true, workerData: job,
    });
    worker.on('message', record);
    worker.on('error', reject);
    worker.on('exit', code => code ? reject(new Error('Worker exited ' + code)) : resolve());
  });
}

async function main() {
  const args = process.argv.slice(2);
  const quick = args.includes('--quick');
  const last = args.find(a => a.startsWith('--last='));
  const count = last ? Number(last.slice('--last='.length)) : ANSWERS_BY_DATE.length;
  if (!Number.isSafeInteger(count) || count < 1 || count > ANSWERS_BY_DATE.length) {
    throw new Error('Use --last=N with a positive number of available puzzles.');
  }
  const startIndex = ANSWERS_BY_DATE.length - count;
  const configArg = args.find(a => a.startsWith('--config='));
  const config = configArg ? loadConfig(configArg.slice('--config='.length)) : DEFAULT_WEIGHT_CONFIG;
  const commitForLog = getGitCommit();
  console.log(`Benchmark: "${config.name}" ${quick ? '(quick approximation)' : '(full search policy)'} [${commitForLog}]`);
  console.log(`Games: ${count} (starting at #${startIndex})`);
  console.log('');

  const t0 = performance.now();
  const games: GameResult[] = [];
  const steps = Number(args.find(a => a.startsWith('--workers='))?.slice(10) ?? 1);
  if (!Number.isInteger(steps) || steps < 1 || steps > 16) throw new Error('Use --workers=1 to 16.');
  function record(game: GameResult) {
    games.push(game);
    if (games.length % 100 === 0 || games.length === count) {
      const elapsed = ((performance.now() - t0) / 1000).toFixed(1);
      const pct = (games.length / count * 100).toFixed(0);
      process.stdout.write(`\r  ${games.length}/${count} (${pct}%) — ${elapsed}s`);
    }
  }

  const job = { start: startIndex, stop: ANSWERS_BY_DATE.length, step: steps, config, quick };
  if (steps === 1) replay(job, record);
  else await Promise.all(Array.from({ length: steps }, (_, i) => runWorker({ ...job, start: startIndex + i }, record)));
  games.sort((a, b) => a.gameIndex - b.gameIndex);
  if (games.length !== count || games.some((g, i) => g.gameIndex !== startIndex + i)) throw new Error('Incomplete replay');
  const durationMs = Math.round(performance.now() - t0);
  console.log(`\n\nDone in ${(durationMs / 1000).toFixed(1)}s\n`);

  const summary = computeSummary(games);

  // Print summary
  console.log(`Solve rate: ${(summary.solveRate * 100).toFixed(1)}% (${summary.solved}/${summary.totalGames})`);
  console.log(`Average guesses: ${summary.averageGuesses.toFixed(3)} (median: ${summary.medianGuesses})`);
  console.log(`Distribution: 1=${summary.distribution[1]} 2=${summary.distribution[2]} 3=${summary.distribution[3]} 4=${summary.distribution[4]} 5=${summary.distribution[5]} 6=${summary.distribution[6]} fail=${summary.distribution.fail}`);
  console.log('');
  console.log(`Pre-reuse era: avg=${summary.byEra.preReuse.averageGuesses.toFixed(3)} solve=${(summary.byEra.preReuse.solveRate * 100).toFixed(1)}% (${summary.byEra.preReuse.games} games)`);
  console.log(`Reuse era:     avg=${summary.byEra.reuse.averageGuesses.toFixed(3)} solve=${(summary.byEra.reuse.solveRate * 100).toFixed(1)}% (${summary.byEra.reuse.games} games)`);
  if (summary.byAnswerType.reusedAnswer.games > 0) {
    console.log(`Reused answers: avg=${summary.byAnswerType.reusedAnswer.averageGuesses.toFixed(3)} (${summary.byAnswerType.reusedAnswer.games} games)`);
  }

  // Save result
  fs.mkdirSync(resultsDir, { recursive: true });
  const gitCommit = commitForLog;
  const filename = `${formatTimestamp()}_${config.name}_${quick ? 'quick' : 'full'}_${gitCommit}.json`;
  const resultPath = path.join(resultsDir, filename);

  const result: BenchmarkResult = {
    timestamp: new Date().toISOString(),
    gitCommit,
    corpusHash: createHash('sha256').update(JSON.stringify([ANSWERS_BY_DATE, puzzleCandidates(new Map()), legalGuesses])).digest('hex'),
    config,
    summary,
    games,
    durationMs,
    quick,
  };

  fs.writeFileSync(resultPath, JSON.stringify(result, null, 2), 'utf8');
  console.log(`\nResults saved: benchmark/results/${filename}`);
}

if (isMainThread) main().catch(error => { console.error(error); process.exitCode = 1; });
else replay(workerData, game => parentPort!.postMessage(game));
