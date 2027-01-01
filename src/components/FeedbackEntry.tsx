'use client';

import { flushSync } from 'react-dom';
import { useRef, useState } from 'react';
import { FeedbackTiles } from './FeedbackTiles';
import type { Tile } from '@/lib/wordle/feedback';

interface FeedbackEntryProps {
  guess: string;
  onGuessChange: (guess: string) => void;
  tiles: Tile[];
  onTilesChange: (tiles: Tile[]) => void;
  onApply: () => void;
  lastGuess: boolean;
  error: string | null;
  dataWarning: string | null;
  suggestion?: string;
  showHint: boolean;
  onCompare?: () => void;
}

export function FeedbackEntry({
  guess, onGuessChange, tiles, onTilesChange, onApply, lastGuess,
  error, dataWarning, suggestion, showHint, onCompare,
}: FeedbackEntryProps) {
  const [editing, setEditing] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const change = useRef<HTMLButtonElement>(null);
  const custom = editing || (suggestion ? guess !== suggestion : !!guess || !!error);
  const action = 'min-h-11 text-[13px] font-medium text-emerald-800 hover:underline dark:text-emerald-300';

  function edit() {
    // Keep focus inside the tap event so mobile keyboards can open.
    flushSync(() => setEditing(true));
    input.current?.focus();
    input.current?.select();
  }

  return (
    <div className="mx-auto max-w-sm">
      <div className="flex min-h-11 flex-wrap items-center justify-between gap-x-2">
        <h2 className="text-sm font-semibold">{custom ? 'Your guess' : 'Match your colors'}</h2>
        {custom ? suggestion && (
          <button className={action} onClick={() => {
            onGuessChange(suggestion);
            setEditing(false);
            requestAnimationFrame(() => change.current?.focus());
          }}>Use {suggestion.toUpperCase()}</button>
        ) : (
          <button ref={change} className={action} onClick={edit}>Played another word?</button>
        )}
      </div>
      {showHint && (
        <p className="mb-3 text-[13px] leading-5 text-zinc-600 dark:text-zinc-300">
          Play a word in Wordle, then match its colors here. Leave gray tiles as they are.
        </p>
      )}
      {custom && (
        <div className="mb-3 flex items-center gap-3">
          <label htmlFor="guess-input" className="sr-only">Your guess</label>
          <input
            ref={input}
            id="guess-input"
            name="guess"
            value={guess}
            onChange={e => {
              setEditing(true);
              onGuessChange(e.target.value.toLowerCase().replace(/[^a-z]/g, ''));
            }}
            onKeyDown={e => {
              if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                e.preventDefault();
                onApply();
              }
            }}
            aria-invalid={!!error}
            aria-describedby={error ? 'feedback-error' : undefined}
            autoComplete="off"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            placeholder="CRANE"
            className="min-h-11 min-w-0 flex-1 rounded-lg border border-zinc-300 bg-transparent px-3 font-mono text-lg font-semibold tracking-widest uppercase dark:border-zinc-600"
            maxLength={5}
          />
          {onCompare && <button onClick={onCompare} className={action}>Compare</button>}
        </div>
      )}
      <FeedbackTiles
        guess={guess}
        tiles={tiles}
        onTilesChange={onTilesChange}
        onClear={() => onTilesChange(['B', 'B', 'B', 'B', 'B'])}
      />
      {error && <div role="alert" id="feedback-error" className="mb-2 text-sm text-red-700 dark:text-red-400">{error}</div>}
      {dataWarning && <div role="status" className="mb-2 text-xs text-amber-700 dark:text-amber-300">{dataWarning}</div>}
      <button
        onClick={onApply}
        disabled={!guess && !custom}
        className="primary-action mt-1 w-full rounded-xl bg-zinc-900 px-4 py-3 text-sm font-semibold text-white hover:bg-zinc-800 disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-white"
      >
        {lastGuess ? 'Record final guess' : tiles.every(t => t === 'G') ? 'Mark solved' : 'Get next guess'}
      </button>
    </div>
  );
}
