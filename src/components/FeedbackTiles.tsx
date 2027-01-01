'use client';

import { useRef, useState } from 'react';
import { Tile } from '@/lib/wordle/feedback';

const TILE_ORDER: Tile[] = ['B', 'Y', 'G'];

function nextTile(t: Tile): Tile {
  const idx = TILE_ORDER.indexOf(t);
  return TILE_ORDER[(idx + 1) % TILE_ORDER.length];
}

function tileClass(t: Tile): string {
  switch (t) {
    case 'G':
      return 'bg-emerald-700 border-emerald-700 text-white shadow-emerald-900/30';
    case 'Y':
      return 'bg-amber-500 border-amber-600 text-zinc-950 shadow-amber-900/30';
    case 'B':
    default:
      return 'bg-zinc-300 border-zinc-400 text-zinc-900 dark:bg-zinc-700 dark:border-zinc-600 dark:text-zinc-50 shadow-zinc-900/10';
  }
}

function tileName(t: Tile): string {
  switch (t) {
    case 'G': return 'Green';
    case 'Y': return 'Yellow';
    case 'B': return 'Gray';
    default: return 'Gray';
  }
}

interface FeedbackTilesProps {
  tiles: Tile[];
  guess: string;
  onTilesChange: (tiles: Tile[]) => void;
  onClear?: () => void;
}

export function FeedbackTiles({ tiles, guess, onTilesChange, onClear }: FeedbackTilesProps) {
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const allDefault = tiles.every((t) => t === 'B');
  const [bouncingIdx, setBouncingIdx] = useState<number | null>(null);

  function handleTileTap(i: number, color = nextTile(tiles[i])) {
    onTilesChange(tiles.map((x, j) => (j === i ? color : x)));
    setBouncingIdx(i);
    setTimeout(() => setBouncingIdx(null), 200);
  }

  return (
    <div className="max-w-sm">
      <div className="grid grid-cols-5 gap-1.5 sm:gap-2">
        {tiles.map((t, i) => (
          <div key={i} className="flex flex-col items-center">
            <button
              ref={el => { buttons.current[i] = el; }}
              data-mark={guess[i] ? t : undefined}
              disabled={!guess[i]}
              onClick={() => handleTileTap(i)}
              onKeyDown={e => {
                if (e.altKey || e.metaKey || e.ctrlKey) return;
                if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
                  e.preventDefault();
                  buttons.current[i + (e.key === 'ArrowRight' ? 1 : -1)]?.focus();
                } else if (/^[012]$/.test(e.key)) {
                  e.preventDefault();
                  handleTileTap(i, TILE_ORDER[Number(e.key)]);
                }
              }}
              className={`aspect-square w-full rounded-lg border text-xl font-bold shadow-sm transition-[transform,background-color,border-color] duration-150 ${tileClass(t)} ${bouncingIdx === i ? 'scale-105' : 'active:scale-95'}`}
              style={bouncingIdx === i ? { transition: 'transform 200ms cubic-bezier(0.34, 1.56, 0.64, 1)' } : undefined}
              aria-label={`Tile ${i + 1}, ${guess[i]?.toUpperCase() ?? 'empty'}: ${tileName(t)}. Space cycles colors. 0 gray, 1 yellow, 2 green.`}
            >
              {guess[i]?.toUpperCase() ?? ''}
            </button>
            {!allDefault && (
              <span className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">{tileName(t)}</span>
            )}
          </div>
        ))}
      </div>
      <div className="flex min-h-11 items-center justify-between gap-2 text-[13px] text-zinc-600 dark:text-zinc-300">
        <span>Tap to change colors.</span>
        {onClear && (
          <button
            onClick={onClear}
            disabled={allDefault}
            className="min-h-11 shrink-0 px-1 font-medium underline-offset-2 enabled:hover:underline disabled:text-zinc-500 dark:disabled:text-zinc-400"
          >
            Clear colors
          </button>
        )}
      </div>
    </div>
  );
}
