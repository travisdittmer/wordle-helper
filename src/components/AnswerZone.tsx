'use client';

import { motion } from 'framer-motion';
import type { Pattern } from '@/lib/wordle/feedback';
import { formatPercent, rankCandidates } from '@/lib/wordle/analysis';
import type { GameStatus } from '@/lib/wordle/game';
import { getSentence } from '@/lib/wordle/sentences';
import { ShareCard } from './ShareCard';

interface AnswerZoneProps {
  candidateCount: number;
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

function RankedChips({ ranked, onSelect }: { ranked: Array<{ word: string; p: number }>; onSelect?: (word: string) => void }) {
  return (
    <div className="mt-3 flex flex-wrap gap-2">
      {ranked.map(({ word, p }, i) => (
        <motion.button
          key={word}
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ delay: i * 0.04, duration: 0.15 }}
          onClick={onSelect ? () => onSelect(word) : undefined}
          disabled={!onSelect}
          className="rounded-lg border border-zinc-300 bg-zinc-100 px-3 py-1.5 font-mono text-sm font-semibold tracking-wide text-zinc-800 transition-colors enabled:hover:border-zinc-400 enabled:hover:bg-zinc-200 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:enabled:hover:border-zinc-500 dark:enabled:hover:bg-zinc-800"
        >
          {word.toUpperCase()}
          <span className="ml-1.5 font-sans text-[10px] font-medium tracking-normal text-zinc-500 dark:text-zinc-400">{formatPercent(p)}</span>
        </motion.button>
      ))}
    </div>
  );
}

export function AnswerZone({ candidateCount, candidates, weights, recommended, isComputing, onSelectWord, history, status, turnsLeft, onConfirmSolved, isProbe, onWhyClick, variant = 'standalone', newLetterCount, solveChance, worstCase }: AnswerZoneProps) {
  const lastGuess = turnsLeft === 1;

  const forecast = recommended?.expectedAttempts != null && (
    <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">
      {recommended.score >= 1 - 1e-12
        ? 'Can solve every remaining candidate by guess six'
        : `${formatPercent(recommended.score)} estimated chance to win by guess six`}
      {!lastGuess && ` · ${recommended.expectedAttempts.toFixed(2)} more guesses on average`}
    </p>
  );

  let content: React.ReactNode;
  let className: string;

  if (status === 'won') {
    const answer = history[history.length - 1].guess;
    const solvedWord = answer.toUpperCase();
    const sentence = getSentence(answer);
    className = variant === 'embedded'
      ? "p-6 border-l-2 border-emerald-500/60"
      : "rounded-xl border-2 border-emerald-400 bg-emerald-50 p-6 dark:border-emerald-500/60 dark:bg-emerald-950/30 solved-glow";
    content = (
      <>
        <motion.div
          initial={{ opacity: 0, y: -4 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1, duration: 0.3 }}
          className="text-sm font-medium text-emerald-700 dark:text-emerald-400"
        >
          Solved!
        </motion.div>
        <div className="mt-1 flex gap-1">
          {solvedWord.split('').map((letter, i) => (
            <motion.span
              key={i}
              initial={{ scale: 0, opacity: 0, y: 12 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              transition={{
                delay: 0.15 + i * 0.08,
                type: 'spring',
                stiffness: 500,
                damping: 15,
              }}
              className="font-mono text-4xl font-bold text-emerald-800 tracking-widest dark:text-emerald-300"
            >
              {letter}
            </motion.span>
          ))}
        </div>
        {sentence && (
          <motion.p
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.6, duration: 0.4 }}
            className="mt-3 text-sm italic text-emerald-700/80 dark:text-emerald-400/70 leading-relaxed"
          >
            {sentence}
          </motion.p>
        )}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.7, duration: 0.4 }}
        >
          <ShareCard history={history} />
        </motion.div>
      </>
    );
  } else if (status === 'lost') {
    const ranked = rankCandidates(candidates, weights).slice(0, 25);
    className = variant === 'embedded'
      ? "p-6"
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
      ? "p-6"
      : "rounded-xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-950";
    content = (
      <>
        <div className="text-sm font-medium text-zinc-600 dark:text-zinc-400">
          {lastGuess ? 'Last guess \u2014 only one word fits' : 'Only one word fits'}
        </div>
        <div className="mt-1 font-mono text-4xl font-bold tracking-widest text-zinc-900 dark:text-white">
          {candidates[0].toUpperCase()}
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-500">
          <span>Play it in Wordle. All green?</span>
          {onConfirmSolved && (
            <button
              onClick={onConfirmSolved}
              className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 font-medium text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-400"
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
      ? "p-6"
      : "rounded-xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-950";
    content = (
      <>
        <div className="text-sm font-medium text-zinc-600 dark:text-zinc-400">
          {candidateCount} possible answers <span className="font-normal text-zinc-500">&middot; most likely first</span>
        </div>
        <RankedChips ranked={ranked} onSelect={onSelectWord} />
        {isComputing && <p role="status" className="mt-3 text-xs text-zinc-500">Finding the best move…</p>}
        {recommended && (
          <div className="mt-3 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900/50 dark:text-zinc-400">
            {lastGuess ? 'Last guess \u2014 most likely answer:' : candidates.includes(recommended.guess) ? 'Best guess:' : 'Best info probe:'}{' '}
            <button
              onClick={() => onSelectWord(recommended.guess)}
              className="font-mono font-semibold text-zinc-900 underline-offset-2 hover:underline dark:text-zinc-200"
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
        {forecast}
        {recommended && onWhyClick && (
          <button
            onClick={onWhyClick}
            className="mt-1 text-xs text-blue-500 hover:text-blue-400 underline-offset-2 hover:underline dark:text-blue-400 dark:hover:text-blue-300"
          >
            Why this guess?
          </button>
        )}
      </>
    );
  } else if (candidateCount === 0) {
    className = variant === 'embedded'
      ? "p-6"
      : "rounded-xl border border-red-300 bg-red-50 p-6 dark:border-red-900/50 dark:bg-red-950/20";
    content = (
      <>
        <div className="text-sm font-medium text-red-600 dark:text-red-400">No possible answers remain</div>
        <div className="mt-1 text-xs text-red-500/70 dark:text-red-400/70">Double-check your feedback tiles, or reset and try again.</div>
      </>
    );
  } else {
    className = variant === 'embedded'
      ? "p-6"
      : "rounded-xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-gradient-to-b dark:from-zinc-900 dark:to-zinc-950";
    content = isComputing ? (
      <div>
        <div className="text-sm font-medium text-zinc-600 dark:text-zinc-400">Finding best guess...</div>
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
      <div>
        <div className="text-sm font-medium text-zinc-600 dark:text-zinc-400">
          {lastGuess ? 'Last guess \u2014 most likely answer' : candidateCount > 50 ? 'Try this word next' : `${candidateCount} left \u2014 try this next`}
        </div>
        <div className="mt-1 font-mono text-4xl font-bold tracking-widest text-zinc-900 dark:text-white">
          {recommended.guess.toUpperCase()}
        </div>
        {isProbe && (
          <div className="mt-1.5 flex items-center gap-1.5">
            <span className="inline-flex items-center rounded-full bg-blue-500/10 px-2 py-0.5 text-[10px] font-medium text-blue-600 dark:text-blue-400">
              probe
            </span>
            <span className="text-[11px] text-zinc-500">Tests letters for your next turn</span>
          </div>
        )}
        {forecast}
        {/* Inline reasoning pills */}
        {(newLetterCount != null || solveChance != null || worstCase != null) && (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {newLetterCount != null && newLetterCount > 0 && (
              <span className="rounded-full bg-blue-500/10 px-2.5 py-0.5 text-[11px] font-medium text-blue-600 dark:text-blue-400">
                {newLetterCount} new letter{newLetterCount !== 1 ? 's' : ''}
              </span>
            )}
            {solveChance != null && solveChance > 0 && (
              <span className="rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                {Math.round(solveChance * 100)}% solve chance
              </span>
            )}
            {worstCase != null && (
              <span className="rounded-full bg-zinc-500/10 px-2.5 py-0.5 text-[11px] font-medium text-zinc-600 dark:text-zinc-400">
                worst case {worstCase} left
              </span>
            )}
          </div>
        )}
        {recommended && onWhyClick && !isComputing && (
          <button
            onClick={onWhyClick}
            className="mt-1 text-xs text-blue-500 hover:text-blue-400 underline-offset-2 hover:underline dark:text-blue-400 dark:hover:text-blue-300"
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
      {content}
    </section>
  );
}
