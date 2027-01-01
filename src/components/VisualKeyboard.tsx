'use client';

export type LetterState = 'correct' | 'present' | 'absent' | 'unknown';

function keyClass(state: LetterState): string {
  switch (state) {
    case 'correct':
      return 'bg-emerald-700 border-emerald-700 text-white';
    case 'present':
      return 'bg-amber-500 border-amber-600 text-zinc-950';
    case 'absent':
      return 'bg-zinc-600 border-zinc-600 text-white dark:bg-zinc-900 dark:border-zinc-700 dark:text-zinc-400';
    default:
      return 'bg-zinc-200 border-zinc-300 text-zinc-900 dark:bg-zinc-700 dark:border-zinc-600 dark:text-zinc-50';
  }
}

const KEYBOARD_ROWS = [
  ['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p'],
  ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l'],
  ['z', 'x', 'c', 'v', 'b', 'n', 'm'],
];

interface VisualKeyboardProps {
  letterStates: Map<string, LetterState>;
}

export function VisualKeyboard({ letterStates }: VisualKeyboardProps) {
  return (
    <div className="flex flex-col items-center gap-1.5">
      {KEYBOARD_ROWS.map((row, ri) => (
        <div key={ri} className="flex w-full max-w-[356px] justify-center gap-1">
          {row.map((key) => {
            const state = letterStates.get(key) ?? 'unknown';
            return (
              <div
                key={key}
                aria-label={`${key.toUpperCase()} ${state}`}
                role="img"
                data-mark={state === 'correct' ? 'G' : state === 'present' ? 'Y' : state === 'absent' ? 'B' : undefined}
                className={`flex h-9 w-[calc((100%_-_36px)/10)] items-center justify-center rounded border text-xs font-bold uppercase ${keyClass(state)}`}
              >
                {key}
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}
