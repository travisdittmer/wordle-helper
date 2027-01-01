'use client';

import { useState } from 'react';
import type { Board } from '@/lib/wordle/engine';
import { isValidPattern, type Tile } from '@/lib/wordle/feedback';
import { reviseGuess } from '@/lib/wordle/session';
import { FeedbackTiles } from './FeedbackTiles';
import { Modal } from './Modal';

export function EditGuess({ index, initial, boards, onSave, onClose }: {
  index: number;
  initial: Board;
  boards: Board[];
  onSave: (boards: Board[]) => void;
  onClose: () => void;
}) {
  const history = boards[boards.length - 1].history;
  const original = history[index];
  const [guess, setGuess] = useState(original.guess);
  const [tiles, setTiles] = useState(original.pattern.split('') as Tile[]);
  const [error, setError] = useState('');
  const [pending, setPending] = useState<ReturnType<typeof reviseGuess>>(null);

  function save() {
    const pattern = tiles.join('');
    if (!isValidPattern(pattern)) return;
    if (!initial.broad.includes(guess)) return setError('Enter a valid five-letter word.');
    if (guess === original.guess && pattern === original.pattern) return onClose();
    const revised = reviseGuess(initial, boards, index, { guess, pattern });
    if (!revised) return setError('No answers fit these colors. Check the tiles and any earlier guesses.');
    if (revised.conflicts.length) return setPending(revised);
    onSave(revised.boards);
  }

  return (
    <Modal titleId="edit-title" onClose={onClose}>
      <div className="mx-auto max-w-sm p-4 sm:p-6">
        <div className="flex items-center justify-between">
          <h2 id="edit-title" className="text-lg font-semibold">Edit guess {index + 1}</h2>
          <button onClick={onClose} className="min-h-11 text-sm text-zinc-600 dark:text-zinc-300">Cancel</button>
        </div>
        {pending ? (
          <div role="alert">
            <p className="my-3 text-sm leading-6">
              Saving this correction will remove the following guesses because they no longer fit.
            </p>
            <ul className="mb-4 text-sm font-semibold">
              {pending.conflicts.map(i => <li key={i}>Guess {i + 1} · {history[i].guess.toUpperCase()}</li>)}
            </ul>
            <button onClick={() => onSave(pending.boards)} className="min-h-11 w-full rounded-lg bg-red-700 px-3 text-sm font-semibold text-white">
              Save and remove {pending.conflicts.length === 1 ? '1 guess' : `${pending.conflicts.length} guesses`}
            </button>
            <button onClick={() => setPending(null)} className="min-h-11 w-full text-sm">Keep editing</button>
          </div>
        ) : (
          <>
            <label htmlFor="edited-word" className="text-sm">Word played</label>
            <input
              id="edited-word" value={guess} maxLength={5} autoComplete="off" spellCheck={false}
              autoCorrect="off" autoCapitalize="none"
              className="mb-4 mt-1 min-h-11 w-full rounded-lg border border-zinc-300 px-3 font-mono text-lg font-semibold uppercase tracking-widest dark:border-zinc-600"
              onChange={e => { setError(''); setGuess(e.target.value.toLowerCase().replace(/[^a-z]/g, '')); }}
              onKeyDown={e => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) save(); }}
            />
            <FeedbackTiles guess={guess} tiles={tiles} onTilesChange={value => { setError(''); setTiles(value); }}
              onClear={() => { setError(''); setTiles(['B', 'B', 'B', 'B', 'B']); }} />
            {error && <p role="alert" className="mb-3 text-sm text-red-700 dark:text-red-400">{error}</p>}
            <button onClick={save} className="min-h-11 w-full rounded-lg bg-zinc-900 text-sm font-semibold text-white dark:bg-zinc-100 dark:text-zinc-900">
              Save changes
            </button>
          </>
        )}
      </div>
    </Modal>
  );
}
