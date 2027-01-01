'use client';

import { useEffect } from 'react';
import { EXACT_LIMIT, EXPANDED_LIMIT } from '@/lib/wordle/endgame';

interface InfoModalProps {
  onClose: () => void;
}

export function InfoModal({ onClose }: InfoModalProps) {
  useEffect(() => {
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = ''; };
  }, []);

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto overscroll-contain bg-black/50 px-4 py-12" onClick={onClose}>
      <div
        className="w-full max-w-lg rounded-xl border border-zinc-200 bg-white p-6 shadow-lg dark:border-zinc-700 dark:bg-zinc-900"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">How it works</h2>
          <button
            onClick={onClose}
            className="text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200"
            aria-label="Close"
          >
            ✕
          </button>
        </div>

        <div className="mt-4 space-y-4 text-sm text-zinc-700 dark:text-zinc-300">
          <div>
            <span className="font-medium">Getting started</span>
            <p className="mt-1 text-zinc-500 dark:text-zinc-400">
              Type your guess (or use the solver&rsquo;s suggestion), tap the tiles to match
              the colors Wordle showed you, then hit Apply. Repeat until solved.
            </p>
          </div>

          <div>
            <span className="font-medium">Probes</span>
            <p className="mt-1 text-zinc-500 dark:text-zinc-400">
              A probe tests letters to help you win on a later turn. For example, it can
              distinguish several answers that share the same ending.
            </p>
          </div>

          <div>
            <span className="font-medium">Answer estimates</span>
            <p className="mt-1 text-zinc-500 dark:text-zinc-400">
              The last 120 puzzles help estimate how often Wordle repeats an answer
              or picks a word outside the usual list. The model considers how long ago
              a word appeared, letter patterns in recent puzzles and word familiarity from{' '}
              <a className="underline" href="/subtlex-license.txt" target="_blank" rel="noreferrer">SUBTLEX</a>
              {' '}and <a className="underline" href="/wordfreq-license.txt" target="_blank" rel="noreferrer">wordfreq</a>.
              After your first guess, every legal word that fits your clues gets a chance.
            </p>
          </div>

          <div>
            <span className="font-medium">Scores</span>
            <p className="mt-1 text-zinc-500 dark:text-zinc-400">
              Explore ranks guesses by the information their colors reveal, measured in bits.
              The main suggestion also considers how many guesses you have left.
            </p>
          </div>

          <div>
            <span className="font-medium">Under the hood</span>
            <p className="mt-1 text-zinc-500 dark:text-zinc-400">
              The solver compares eight opening words using today’s estimated answer
              probabilities and the guesses each clue would lead to.
              You can start with any legal word. After each clue, the solver simulates
              follow-up guesses for likely answers and words that separate them.
            </p>
            <p className="mt-1 text-zinc-500 dark:text-zinc-400">
              With {EXACT_LIMIT} or fewer candidates or just two guesses left, the solver
              checks which move gives you the best chance to win by guess six. With four
              or more guesses left, it can search up to {EXPANDED_LIMIT} candidates this way.
              Ties favor fewer attempts on average. Forecasts assume optimal follow-up
              guesses and an answer among the remaining candidates.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
