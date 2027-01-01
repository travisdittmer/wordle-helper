'use client';

import { useLayoutEffect, useRef, type ReactNode } from 'react';

export function Modal({ titleId, onClose, children, drawer = false }: {
  titleId: string; onClose: () => void; children: ReactNode; drawer?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const dialog = ref.current!;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    dialog.showModal();
    return () => {
      dialog.close();
      document.body.style.overflow = previous;
    };
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={onClose}
      onClick={e => { if (e.target === e.currentTarget) onClose(); }}
      className={`max-h-none max-w-none overflow-hidden bg-transparent text-zinc-900 backdrop:bg-black/50 dark:text-zinc-100 ${drawer
        ? 'mt-auto w-full rounded-t-2xl md:ml-auto md:mt-0 md:w-96 md:rounded-l-2xl md:rounded-tr-none'
        : 'm-auto w-[min(32rem,92vw)] rounded-xl'}`}
    >
      <div className={`overflow-y-auto overscroll-contain bg-white dark:bg-zinc-950 ${drawer ? 'max-h-[85dvh] md:h-dvh md:max-h-screen' : 'max-h-[85dvh]'}`}>
        {children}
      </div>
    </dialog>
  );
}
