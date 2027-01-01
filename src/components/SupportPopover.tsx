'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';

function venmoUrl(): string {
  if (typeof navigator !== 'undefined' && /iPhone|iPad|iPod|Android/i.test(navigator.userAgent)) {
    return 'venmo://paycharge?txn=pay&recipients=arco42';
  }
  return 'https://venmo.com/arco42';
}

export function SupportPopover({ onHelp, symbols, onToggleSymbols }: {
  onHelp?: () => void; symbols?: boolean; onToggleSymbols?: () => void;
}) {
  const toggle = useRef<HTMLButtonElement>(null);
  const label = onHelp ? 'More options' : 'Support this project';
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function onClickOutside(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, [open]);

  return (
    <div className="relative inline-block" ref={ref}
      onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false); }}
      onKeyDown={e => {
        if (e.key === 'Escape') {
          setOpen(false);
          toggle.current?.focus();
        }
      }}>
      <button
        ref={toggle}
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="flex size-11 items-center justify-center rounded-md text-lg text-zinc-600 hover:text-zinc-600 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:text-zinc-400 dark:hover:bg-zinc-800/50 transition-colors"
        aria-label={label}
        title={label}
      >
        {onHelp ? '•••' : '♥'}
      </button>

      {open && (
        <div className="absolute top-full right-0 z-50 w-56 rounded-lg border border-zinc-200 bg-white p-2 shadow-lg dark:border-zinc-700 dark:bg-zinc-900">
          {onHelp && (
            <div className="mb-2 grid border-b border-zinc-200 pb-1 text-sm dark:border-zinc-700">
              <button className="min-h-11 rounded-md px-2 text-left hover:bg-zinc-100 dark:hover:bg-zinc-800" onClick={() => {
                toggle.current?.focus();
                setOpen(false);
                onHelp();
              }}>How it works</button>
              <button role="switch" aria-checked={symbols} onClick={onToggleSymbols}
                className="flex min-h-11 items-center justify-between rounded-md px-2 text-left hover:bg-zinc-100 dark:hover:bg-zinc-800">
                Feedback symbols
                <span aria-hidden="true" className={`flex h-5 w-9 items-center rounded-full p-0.5 ${symbols ? 'bg-emerald-700' : 'bg-zinc-400'}`}>
                  <span className={`size-4 rounded-full bg-white transition-transform ${symbols ? 'translate-x-4' : ''}`} />
                </span>
              </button>
              {symbols && <p className="px-2 pb-2 text-xs text-zinc-600 dark:text-zinc-300">× Gray　↔ Yellow　✓ Green</p>}
              <Link href="/history" target="_blank" rel="noopener" className="flex min-h-11 items-center rounded-md px-2 hover:bg-zinc-100 dark:hover:bg-zinc-800">
                Answer history ↗
              </Link>
            </div>
          )}
          <div className="px-2 text-xs font-medium text-zinc-600 dark:text-zinc-400">Support this project</div>
          <div className="flex flex-col gap-1">
            <a
              href="https://ko-fi.com/arco42"
              target="_blank"
              rel="noopener noreferrer"
              className="flex min-h-11 items-center gap-2 rounded-md px-2 py-1.5 text-xs text-zinc-700 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800"
            >
              <span className="text-sm">&#9749;</span>
              Ko-fi
            </a>
            <a
              href={venmoUrl()}
              target="_blank"
              rel="noopener noreferrer"
              className="flex min-h-11 items-center gap-2 rounded-md px-2 py-1.5 text-xs text-zinc-700 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800"
            >
              <VenmoIcon />
              Venmo
            </a>
          </div>
        </div>
      )}
    </div>
  );
}

function VenmoIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" className="text-zinc-500 dark:text-zinc-400">
      <path d="M19.27 2c.94 1.55 1.36 3.15 1.36 5.18 0 6.45-5.5 14.82-9.97 20.72H3.15L0 3.8l6.8-.62 1.82 14.58C10.7 14.3 13.3 8.68 13.3 5.35c0-1.92-.33-3.23-.94-4.28L19.27 2z" />
    </svg>
  );
}
