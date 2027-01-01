'use client';

import { useLayoutEffect, useRef } from 'react';
import type { Pattern } from '@/lib/wordle/feedback';
import { explainGuess, formatPercent, rankCandidates } from '@/lib/wordle/analysis';
import type { GameStatus } from '@/lib/wordle/game';
import { getSentence } from '@/lib/wordle/sentences';
import { ShareCard } from './ShareCard';

interface AnswerZoneProps {
  candidateCount: number;
  previousCount?: number | null;
  celebrate?: boolean;
  candidates: string[];
  /** Prior weights for `candidates` (same order); used for estimated chances. */
  weights: number[];
  recommended: { guess: string; score: number; expectedAttempts?: number } | null;
  isComputing: boolean;
  onSelectWord: (word: string) => void;
  history: Array<{ guess: string; pattern: Pattern }>;
  status: GameStatus;
  /** Guesses remaining, including the next one. */
  turnsLeft: number;
  /** Record the single remaining candidate as played with all-green feedback. */
  onConfirmSolved?: () => void;
  /** Whether the recommended guess is a probe (not a possible answer). */
  isProbe?: boolean;
  onWhyClick?: () => void;
  /** Display variant: 'standalone' renders full card chrome, 'embedded' strips border/bg for use inside a parent card. */
  variant?: 'standalone' | 'embedded';
  newLetterCount?: number;
  solveChance?: number;
  worstCase?: number;
}

function CandidateCount({ count, from, opening }: { count: number; from: number | null; opening: boolean }) {
  const number = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const el = number.current!;
    el.textContent = count.toLocaleString();
    if (!from || from <= count || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const difference = from - count;
    const start = performance.now();
    let frame: number;
    function update() {
      const progress = Math.min(1, (performance.now() - start) / 320);
      el.textContent = Math.round(count + difference * (1 - progress) ** 3).toLocaleString();
      if (progress < 1) frame = requestAnimationFrame(update);
    }
    update();
    return () => cancelAnimationFrame(frame);
  }, [count, from]);

  return (
    <div className="mb-2 flex flex-wrap items-center justify-between gap-x-2 text-[13px] tabular-nums">
      <span className="font-semibold text-emerald-800 dark:text-emerald-300">
        <span aria-hidden="true" ref={number} /><span className="sr-only">{count}</span>
        {count === 1 ? ' possible answer' : ' possible answers'}
      </span>
      {from && from > count && (
        <span className="text-xs text-zinc-600 dark:text-zinc-400">
          {(from - count).toLocaleString()} {opening ? 'dictionary words ' : ''}ruled out
        </span>
      )}
    </div>
  );
}

function RankedChips({ ranked, onSelect }: { ranked: Array<{ word: string; p: number }>; onSelect?: (word: string) => void }) {
  return (
    <div className="mt-3 flex flex-wrap gap-2">
      {ranked.map(({ word, p }, i) => (
        <button
          key={word}
          style={{ animationDelay: `${Math.min(i, 5) * 25}ms` }}
          onClick={onSelect ? () => onSelect(word) : undefined}
          disabled={!onSelect}
          className="guess-in min-h-11 rounded-lg border border-zinc-300 bg-zinc-100 px-3 py-1.5 font-mono text-sm font-semibold tracking-wide text-zinc-800 transition-colors enabled:hover:border-zinc-400 enabled:hover:bg-zinc-200 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:enabled:hover:border-zinc-500 dark:enabled:hover:bg-zinc-800"
        >
          {word.toUpperCase()}
          <span className="ml-1.5 font-sans text-xs font-medium tracking-normal text-zinc-600 dark:text-zinc-400">{formatPercent(p)}</span>
        </button>
      ))}
    </div>
  );
}

export function AnswerZone({ candidateCount, previousCount = null, celebrate, candidates, weights, recommended, isComputing, onSelectWord, history, status, turnsLeft, onConfirmSolved, isProbe, onWhyClick, variant = 'standalone', newLetterCount, solveChance, worstCase }: AnswerZoneProps) {
  const lastGuess = turnsLeft === 1;

  const forecast = recommended?.expectedAttempts != null && (
    <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">
      {recommended.score >= 1 - 1e-12
        ? 'Can solve every remaining candidate by guess six'
        : `${formatPercent(recommended.score)} estimated chance to win by guess six`}
      {!lastGuess && ` · ${recommended.expectedAttempts.toFixed(2)} more guesses on average`}
    </p>
  );

  const reason = recommended && (
    <p className="mt-2 text-sm leading-5 text-zinc-700 dark:text-zinc-300">
      {explainGuess(recommended.guess, history, !!isProbe, lastGuess)}
    </p>
  );

  const stats = recommended && solveChance != null && (
    <div className="mt-2 flex flex-wrap gap-1.5 text-xs font-medium tabular-nums">
      {newLetterCount != null && newLetterCount > 0 && !lastGuess && (
        <span className="rounded-full bg-blue-500/10 px-2.5 py-1 text-blue-800 dark:text-blue-300">
          {newLetterCount} new letter{newLetterCount === 1 ? '' : 's'}
        </span>
      )}
      {worstCase != null && history.length > 0 && !lastGuess && (
        <span className="rounded-full bg-zinc-500/10 px-2.5 py-1 text-zinc-700 dark:text-zinc-300">
          At most {worstCase.toLocaleString()} left
        </span>
      )}
      {solveChance > 0 && (
        <span className="rounded-full bg-emerald-500/10 px-2.5 py-1 text-emerald-800 dark:text-emerald-300">
          {formatPercent(solveChance)} chance to solve this turn
        </span>
      )}
    </div>
  );

  let content: React.ReactNode;
  let className: string;

  if (status === 'won') {
    const answer = history[history.length - 1].guess;
    const solvedWord = answer.toUpperCase();
    const sentence = getSentence(answer);
    className = `relative overflow-hidden bg-gradient-to-br from-emerald-50 to-white p-5 dark:from-emerald-950/60 dark:to-zinc-950 ${celebrate ? 'celebrate' : ''}`;
    content = (
      <>
        <div className="flex items-center gap-2 text-sm font-semibold text-emerald-800 dark:text-emerald-300">
          <span aria-hidden="true" className="grid size-6 place-items-center rounded-full bg-emerald-700 text-white">✓</span>
          <span>Solved!</span>
          <span className="text-xs font-normal text-zinc-600 dark:text-zinc-300">
            {history.length} of 6 guesses
          </span>
        </div>
        <div className="relative mt-4 grid max-w-xs grid-cols-5 gap-1.5">
          <span className="sr-only">{solvedWord}</span>
          {solvedWord.split('').map((letter, i) => (
            <span key={i} aria-hidden="true" data-mark="G" style={{ animationDelay: `${i * 65}ms` }}
              className="winning-tile grid aspect-square place-items-center rounded-lg bg-emerald-700 font-mono text-2xl font-bold text-white shadow-sm">
              {letter}
            </span>
          ))}
        </div>
        {sentence && <p className="mt-4 text-sm italic leading-relaxed text-zinc-700 dark:text-zinc-300">{sentence}</p>}
        <ShareCard history={history} />
      </>
    );
  } else if (status === 'lost') {
    const ranked = rankCandidates(candidates, weights).slice(0, 25);
    className = variant === 'embedded'
      ? "p-4 sm:px-6"
      : "rounded-xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-950";
    content = (
      <>
        <div className="text-sm font-medium text-zinc-600 dark:text-zinc-400">Out of guesses</div>
        {ranked.length > 0 && (
          <>
            <div className="mt-1 text-xs text-zinc-500">Most likely answers, with estimated chances:</div>
            <RankedChips ranked={ranked} />
          </>
        )}
        <div className="mt-3 text-xs text-zinc-500">Undo to fix a tile, or start over.</div>
      </>
    );
  } else if (candidateCount === 1) {
    className = variant === 'embedded'
      ? "p-4 sm:px-6"
      : "rounded-xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-950";
    content = (
      <>
        <div className="text-sm font-medium text-zinc-600 dark:text-zinc-400">
          {lastGuess ? 'Last guess \u2014 only one word fits' : 'Only one word fits'}
        </div>
        <div className="guess-in mt-1 font-mono text-4xl font-bold tracking-widest text-zinc-900 dark:text-white">
          {candidates[0].toUpperCase()}
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-500">
          <span>Play it in Wordle. All green?</span>
          {onConfirmSolved && (
            <button
              onClick={onConfirmSolved}
              className="min-h-11 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 font-medium text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-400"
            >
              Mark solved
            </button>
          )}
        </div>
      </>
    );
  } else if (candidateCount >= 2 && candidateCount <= 25) {
    const ranked = rankCandidates(candidates, weights);
    className = variant === 'embedded'
      ? "p-4 sm:px-6"
      : "rounded-xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-950";
    content = (
      <>
        <div className="text-sm font-medium text-zinc-600 dark:text-zinc-400">
          Most likely first
        </div>
        <RankedChips ranked={ranked} onSelect={onSelectWord} />
        {isComputing && <p role="status" className="mt-3 text-xs text-zinc-500">Finding the best move…</p>}
        {recommended && (
          <div className="guess-in mt-3 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900/50 dark:text-zinc-400">
            {lastGuess ? 'Last guess \u2014 most likely answer:' : candidates.includes(recommended.guess) ? 'Best guess:' : 'Best info probe:'}{' '}
            <button
              onClick={() => onSelectWord(recommended.guess)}
              className="min-h-11 px-1 font-mono font-semibold text-zinc-900 underline-offset-2 hover:underline dark:text-zinc-200"
            >
              {recommended.guess.toUpperCase()}
            </button>
            {!candidates.includes(recommended.guess) && (
              <span className="ml-1.5 inline-flex items-center rounded-full bg-blue-500/10 px-2 py-0.5 text-[10px] font-medium text-blue-600 dark:text-blue-400">
                probe
              </span>
            )}
          </div>
        )}
        {reason}
        {forecast}
        {stats}
        {recommended && onWhyClick && (
          <button
            onClick={onWhyClick}
            className="-mb-2 min-h-11 text-[13px] font-medium text-emerald-800 underline-offset-2 hover:underline dark:text-emerald-300"
          >
            Why this guess?
          </button>
        )}
      </>
    );
  } else if (candidateCount === 0) {
    className = variant === 'embedded'
      ? "p-4 sm:px-6"
      : "rounded-xl border border-red-300 bg-red-50 p-6 dark:border-red-900/50 dark:bg-red-950/20";
    content = (
      <>
        <div className="text-sm font-medium text-red-600 dark:text-red-400">No possible answers remain</div>
        <div className="mt-1 text-xs text-red-500/70 dark:text-red-400/70">Double-check your feedback tiles, or reset and try again.</div>
      </>
    );
  } else {
    className = variant === 'embedded'
      ? "p-4 sm:px-6"
      : "rounded-xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-gradient-to-b dark:from-zinc-900 dark:to-zinc-950";
    content = isComputing ? (
      <div>
        <div className="text-sm font-medium text-zinc-600 dark:text-zinc-400">Finding the best guess…</div>
        <div className="mt-2 flex gap-1">
          {[0, 1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="h-10 w-10 rounded-lg bg-zinc-200 animate-pulse dark:bg-zinc-800"
              style={{ animationDelay: `${i * 100}ms` }}
            />
          ))}
        </div>
        <div className="mt-3 flex gap-1.5">
          <div className="h-5 w-20 rounded-full bg-zinc-200/50 animate-pulse dark:bg-zinc-800/50" style={{ animationDelay: '200ms' }} />
          <div className="h-5 w-24 rounded-full bg-zinc-200/50 animate-pulse dark:bg-zinc-800/50" style={{ animationDelay: '300ms' }} />
        </div>
      </div>
    ) : recommended ? (
      <div className="guess-in">
        <div className="text-sm font-medium text-zinc-600 dark:text-zinc-400">
          {lastGuess ? 'Last guess \u2014 most likely answer' : history.length ? 'Best next guess' : 'Recommended opening'}
        </div>
        <div className="mt-1 flex flex-wrap items-center justify-between gap-x-3">
          <span className="font-mono text-4xl font-bold tracking-widest text-zinc-900 dark:text-white">{recommended.guess.toUpperCase()}</span>
          {!history.length && <span className="text-[13px] font-medium tabular-nums text-zinc-600 dark:text-zinc-300">{candidateCount.toLocaleString()} possible answers</span>}
        </div>
        {reason}
        {forecast}
        {stats}
        {recommended && onWhyClick && !isComputing && (
          <button
            onClick={onWhyClick}
            className="-mb-2 min-h-11 text-[13px] font-medium text-emerald-800 underline-offset-2 hover:underline dark:text-emerald-300"
          >
            Why this guess?
          </button>
        )}
      </div>
    ) : (
      <div className="text-sm text-zinc-500">Enter your first guess below</div>
    );
  }

  return (
    <section className={className} aria-live="polite">
      {history.length > 0 && status === 'playing' && candidateCount > 0 && (
        <CandidateCount count={candidateCount} from={previousCount} opening={history.length === 1} />
      )}
      {content}
    </section>
  );
}
