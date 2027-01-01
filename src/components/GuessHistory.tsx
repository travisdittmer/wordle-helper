'use client';

import { Pattern, Tile } from '@/lib/wordle/feedback';

function tileClassSmall(t: Tile): string {
  switch (t) {
    case 'G':
      return 'bg-emerald-700 text-white';
    case 'Y':
      return 'bg-amber-500 text-zinc-950';
    case 'B':
    default:
      return 'bg-zinc-300 text-zinc-900 dark:bg-zinc-700 dark:text-zinc-50';
  }
}

interface GuessHistoryProps {
  onEdit: (index: number) => void;
  history: Array<{ guess: string; pattern: Pattern }>;
}

export function GuessHistory({ history, onEdit }: GuessHistoryProps) {
  if (history.length === 0) {
    return <div className="text-sm text-zinc-500 dark:text-zinc-400">No guesses yet.</div>;
  }

  return (
    <ul className="space-y-1">
      {history.map(({ guess, pattern }, index) => (
        <li key={index}>
          <button
            onClick={() => onEdit(index)}
            className="group flex min-h-11 w-full items-center gap-1 rounded-lg text-sm hover:bg-zinc-50 dark:hover:bg-zinc-900"
            aria-label={`Edit guess ${index + 1}, ${guess.toUpperCase()}. ${guess.split('').map((letter, i) =>
              `${letter.toUpperCase()} ${pattern[i] === 'G' ? 'green' : pattern[i] === 'Y' ? 'yellow' : 'gray'}`
            ).join(', ')}`}
          >
            <span className="mr-1 w-3 text-xs tabular-nums text-zinc-600 dark:text-zinc-400">{index + 1}</span>
            {guess.split('').map((letter, i) => (
              <span key={i} data-mark={pattern[i]}
                className={`flex size-9 items-center justify-center rounded-md font-mono font-bold ${tileClassSmall(pattern[i] as Tile)}`}>
                {letter.toUpperCase()}
              </span>
            ))}
            <span className="ml-auto px-1 text-[13px] font-medium text-emerald-800 group-hover:underline dark:text-emerald-300">Edit</span>
          </button>
        </li>
      ))}
    </ul>
  );
}
