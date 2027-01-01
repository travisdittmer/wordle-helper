'use client';

import { Modal } from './Modal';
import { EXACT_LIMIT, EXPANDED_LIMIT } from '@/lib/wordle/endgame';

interface InfoModalProps {
  onClose: () => void;
}

export function InfoModal({ onClose }: InfoModalProps) {
  return (
    <Modal titleId="help-title" onClose={onClose}>
      <div className="p-5">
        <div className="flex items-center justify-between">
          <h2 id="help-title" className="text-lg font-semibold">How it works</h2>
          <button
            onClick={onClose}
            className="size-11 text-zinc-600 dark:text-zinc-300 hover:text-zinc-600 dark:hover:text-zinc-200"
            aria-label="Close"
          >
            ✕
          </button>
        </div>

        <div className="mt-4 space-y-4 text-sm text-zinc-700 dark:text-zinc-300">
          <div>
            <span className="font-medium">Getting started</span>
            <p className="mt-1 text-zinc-500 dark:text-zinc-400">
              Play the suggested word in Wordle or choose “Played another word?” to enter your own.
              Tap tiles to cycle through gray, yellow and green, then select Get next guess.
              This browser saves your progress for today when storage is available.
            </p>
          </div>
          <div>
            <span className="font-medium">Corrections and symbols</span>
            <p className="mt-1 text-zinc-600 dark:text-zinc-400">
              Select an earlier guess to change its word or colors. Later guesses stay if they still fit.
              Turn on Feedback symbols under More options to mark gray with ×, yellow with ↔ and green with ✓.
            </p>
          </div>
          <div>
            <span className="font-medium">Keyboard controls</span>
            <p className="mt-1 text-zinc-600 dark:text-zinc-400">
              Tab to a tile. Press Space to cycle colors, or 0 for gray, 1 for yellow and 2 for green.
              Use the arrow keys to move between tiles. Enter in the word field submits your feedback.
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
    </Modal>
  );
}
