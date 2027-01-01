'use client';

import { useMemo, useState } from 'react';
import type { Pattern } from '@/lib/wordle/feedback';
import { Modal } from './Modal';
import { analyzeGuess, explainGuess, formatPercent, letterCoverage, type GuessAnalysis, type LetterCoverageResult } from '@/lib/wordle/analysis';
import { turnsLeft } from '@/lib/wordle/game';
import { scoreGuessWeightedEntropy } from '@/lib/wordle/solver';

interface AnalysisDrawerProps {
  open: boolean;
  onClose: () => void;
  guess: string;
  candidates: string[];
  weights: number[];
  history: Array<{ guess: string; pattern: Pattern }>;
  /** The solver's recommended guess, shown for comparison when analyzing a custom guess. */
  recommendedGuess?: string;
}

function TileSquare({ tile }: { tile: string }) {
  const bg = tile === 'G' ? 'bg-emerald-700 text-white' : tile === 'Y' ? 'bg-amber-500 text-zinc-950' : 'bg-zinc-300 text-zinc-900 dark:bg-zinc-700 dark:text-white';
  return <span data-mark={tile} className={`pattern-square inline-block h-4 w-4 rounded-sm ${bg}`} />;
}

function PatternOutcomes({ analysis, guess }: { analysis: GuessAnalysis; guess: string }) {
  const [expanded, setExpanded] = useState(false);

  // analyzeGuess orders patterns by descending probability.
  const sorted = analysis.partitions;
  const threshold = 25;
  const showAll = sorted.length <= threshold || expanded;
  const visible = showAll ? sorted : sorted.slice(0, 15);
  const hiddenCount = sorted.length - visible.length;
  const totalWeight = sorted.reduce((sum, p) => sum + p.totalWeight, 0);

  return (
    <section>
      <h3 className="text-xs font-semibold uppercase tracking-wide text-zinc-600 dark:text-zinc-400 mb-3">
        Most likely colors for {guess.toUpperCase()}
      </h3>
      <div className="space-y-0">
        {visible.map((p, idx) => {
          const isSolve = p.pattern === 'GGGGG';
          let outcomeText: string;
          if (isSolve) {
            outcomeText = 'solved!';
          } else if (p.candidates.length <= 3) {
            outcomeText = p.candidates.map(c => c.toUpperCase()).join(', ');
          } else {
            outcomeText = `${p.candidates.length} remaining`;
          }
          const isLast = idx === visible.length - 1 && hiddenCount === 0;
          return (
            <div key={p.pattern} className="flex items-stretch text-xs">
              {/* Left gutter: connecting line */}
              <div className="relative w-5 shrink-0">
                <div className={`absolute left-2 top-0 w-px bg-zinc-300 dark:bg-zinc-700 ${isLast ? 'h-1/2' : 'h-full'}`} />
                <div className="absolute left-[5px] top-1/2 -translate-y-1/2 h-1.5 w-1.5 rounded-full border border-zinc-400 bg-white dark:border-zinc-600 dark:bg-zinc-900" />
              </div>
              {/* Row content */}
              <div className="flex flex-1 items-center gap-2 py-1.5">
                <div className="flex gap-0.5" role="img" aria-label={p.pattern.split('').map(t => t === 'G' ? 'green' : t === 'Y' ? 'yellow' : 'gray').join(', ')}>
                  {p.pattern.split('').map((tile, i) => (
                    <TileSquare key={i} tile={tile} />
                  ))}
                </div>
                <span className="text-zinc-400 dark:text-zinc-600">&rarr;</span>
                <span className={`flex-1 ${isSolve ? 'text-green-600 dark:text-green-400 font-medium' : 'text-zinc-700 dark:text-zinc-300'}`}>
                  {outcomeText}
                </span>
                <span className="text-zinc-600 dark:text-zinc-300 tabular-nums text-xs">{formatPercent(totalWeight ? p.totalWeight / totalWeight : 0)}</span>
              </div>
            </div>
          );
        })}
        {hiddenCount > 0 && (
          <div className="flex items-stretch text-xs">
            <div className="relative w-5 shrink-0">
              <div className="absolute left-2 top-0 w-px bg-zinc-300 dark:bg-zinc-700 h-1/2" />
              <div className="absolute left-[5px] top-1/2 -translate-y-1/2 h-1.5 w-1.5 rounded-full border border-zinc-400 bg-white dark:border-zinc-600 dark:bg-zinc-900" />
            </div>
            <button
              onClick={() => setExpanded(true)}
              className="min-h-11 text-zinc-600 dark:text-zinc-300 hover:text-zinc-700 dark:hover:text-zinc-300 underline-offset-2 hover:underline"
            >
              {hiddenCount} more outcome{hiddenCount === 1 ? '' : 's'}...
            </button>
          </div>
        )}
      </div>
    </section>
  );
}

function LetterCoverageSection({ coverage, guess }: { coverage: LetterCoverageResult; guess: string }) {
  return (
    <section>
      <h3 className="text-xs font-semibold uppercase tracking-wide text-zinc-600 dark:text-zinc-400 mb-2">
        Letter coverage
      </h3>
      <div className="flex gap-1.5">
        {guess.split('').map((letter, i) => {
          const status = coverage.retested.get(letter);
          const isNew = !status;
          let bg: string;
          let textColor: string;
          if (isNew) {
            bg = 'bg-blue-100 border-blue-300 dark:bg-blue-600/20 dark:border-blue-500/50';
            textColor = 'text-blue-700 dark:text-blue-300';
          } else if (status === 'correct') {
            bg = 'bg-green-100 border-green-300 dark:bg-green-600/20 dark:border-green-500/50';
            textColor = 'text-green-700 dark:text-green-300';
          } else if (status === 'present') {
            bg = 'bg-yellow-100 border-yellow-300 dark:bg-yellow-600/20 dark:border-yellow-500/50';
            textColor = 'text-yellow-700 dark:text-yellow-300';
          } else {
            bg = 'bg-zinc-100 border-zinc-300 dark:bg-zinc-800/50 dark:border-zinc-700';
            textColor = 'text-zinc-400 dark:text-zinc-500 line-through';
          }
          return (
            <div
              key={i}
              data-mark={status === 'correct' ? 'G' : status === 'present' ? 'Y' : status === 'absent' ? 'B' : undefined}
              className={`flex h-10 w-10 items-center justify-center rounded-lg border font-mono text-sm font-bold ${bg} ${textColor}`}
            >
              {letter.toUpperCase()}
            </div>
          );
        })}
      </div>
      <p className="mt-2 text-[13px] text-zinc-600 dark:text-zinc-300">
        {coverage.newLetters.length ? `New letters · ${coverage.newLetters.join(', ').toUpperCase()}` : 'All letters previously tested'}
      </p>
    </section>
  );
}

function StatsSummary({ analysis, guess, compared }: {
  analysis: GuessAnalysis;
  guess: string;
  compared?: { guess: string; analysis: GuessAnalysis };
}) {
  const metrics = [
    { label: 'Feedback patterns', value: (a: GuessAnalysis) => a.partitions.length },
    { label: 'Most answers left', value: (a: GuessAnalysis) => a.worstCase },
    { label: 'Solve this turn', value: (a: GuessAnalysis) => formatPercent(a.solveChance) },
  ];
  return (
    <table className="w-full text-left text-[13px] tabular-nums">
      <caption className="sr-only">Guess statistics</caption>
      <thead>
        <tr className="text-right">
          <th scope="col" className="text-left font-medium text-zinc-600 dark:text-zinc-400">Estimates</th>
          <th scope="col" className="font-mono text-sm">{guess.toUpperCase()}</th>
          {compared && <th scope="col" className="font-mono text-sm">{compared.guess.toUpperCase()}</th>}
        </tr>
      </thead>
      <tbody>
        {metrics.map(({ label, value }) => (
          <tr key={label} className="border-b border-zinc-200 dark:border-zinc-800">
            <th scope="row" className="py-2 font-normal text-zinc-600 dark:text-zinc-300">{label}</th>
            <td className="text-right font-semibold">{value(analysis)}</td>
            {compared && <td className="text-right font-semibold">{value(compared.analysis)}</td>}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function AnalysisDrawer({ open, onClose, guess, candidates, weights, history, recommendedGuess }: AnalysisDrawerProps) {
  const isCustom = recommendedGuess != null && guess !== recommendedGuess;
  const analysis = useMemo(() => {
    if (!open || !guess || candidates.length === 0) return null;
    return analyzeGuess(guess, candidates, weights);
  }, [open, guess, candidates, weights]);

  const score = useMemo(() => {
    if (!open || !guess || candidates.length === 0) return 0;
    return scoreGuessWeightedEntropy(guess, candidates, weights);
  }, [open, guess, candidates, weights]);

  const coverage = useMemo(() => {
    if (!open || !guess) return null;
    return letterCoverage(guess, history);
  }, [open, guess, history]);

  const recommendedAnalysis = useMemo(() => {
    if (!open || !isCustom || !recommendedGuess || candidates.length === 0) return null;
    return analyzeGuess(recommendedGuess, candidates, weights);
  }, [open, isCustom, recommendedGuess, candidates, weights]);

  const recommendedScore = useMemo(() => {
    if (!open || !isCustom || !recommendedGuess || candidates.length === 0) return 0;
    return scoreGuessWeightedEntropy(recommendedGuess, candidates, weights);
  }, [open, isCustom, recommendedGuess, candidates, weights]);

  if (!open || !analysis || !coverage) return null;

  return (
    <Modal drawer titleId="analysis-title" onClose={onClose}>
        <div className="sticky top-0 z-10 flex items-center justify-between bg-white px-4 py-3 border-b border-zinc-200 dark:bg-zinc-950 dark:border-zinc-800">
          <div>
            <h2 id="analysis-title" className="text-base font-semibold">
              {isCustom ? `Analyzing ${guess.toUpperCase()}` : `Why ${guess.toUpperCase()}?`}
            </h2>
            {isCustom && (
              <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-0.5">
                vs. solver pick {recommendedGuess.toUpperCase()}
              </p>
            )}
          </div>
          <button onClick={onClose} className="flex size-11 items-center justify-center rounded-full text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200" aria-label="Close analysis">&times;</button>
        </div>
        <div className="space-y-4 px-5 py-4">
          <p className="text-sm leading-5">
            {isCustom && turnsLeft(history) === 1
              ? `This word has a ${formatPercent(analysis.solveChance)} estimated chance of solving on your final turn.`
              : explainGuess(guess, history, history.length > 0 && !candidates.includes(guess), turnsLeft(history) === 1)}
          </p>
          <StatsSummary
            analysis={analysis}
            guess={guess}
            compared={isCustom && recommendedAnalysis ? { guess: recommendedGuess, analysis: recommendedAnalysis } : undefined}
          />
          {history.length === 0 && (
            <p className="text-[13px] text-zinc-600 dark:text-zinc-300">
              These estimates use the opening list of {candidates.length.toLocaleString()} answers.
              After your first guess, the solver also checks the wider dictionary.
            </p>
          )}
          <LetterCoverageSection coverage={coverage} guess={guess} />
          <details className="border-t border-zinc-200 dark:border-zinc-800">
            <summary className="cursor-pointer py-3 text-sm font-medium">Possible outcomes</summary>
            <PatternOutcomes analysis={analysis} guess={guess} />
          </details>
          <details className="border-t border-zinc-200 dark:border-zinc-800">
            <summary className="cursor-pointer py-3 text-sm font-medium">Advanced statistics</summary>
            <div className="space-y-2 text-[13px] tabular-nums">
              <p>Information gain measures how much the colors are expected to narrow down the answer. Higher values reveal more.</p>
              <p>{guess.toUpperCase()} · {score.toFixed(2)} bits</p>
              {isCustom && <p>{recommendedGuess.toUpperCase()} · {recommendedScore.toFixed(2)} bits</p>}
            </div>
          </details>
        </div>
    </Modal>
  );
}
