'use client';

// A centered dialog over a dimmed page. The ✕ in the corner, Escape or clicking outside closes it
// (unless busy).

import { useEffect, useId } from 'react';
import { useTranslations } from 'next-intl';
import { X } from './icons';

export function Modal(props: {
  title: string;
  onClose: () => void;
  busy?: boolean;
  children: React.ReactNode;
  footer?: React.ReactNode;
  /** Wider dialog (e.g. the upload dialog). */
  width?: string;
  /** The body handles its own padding and scrolling. */
  bare?: boolean;
  /** Stacking layer, for a dialog opened on top of another one. */
  layer?: 'z-[90]' | 'z-[95]';
}) {
  const titleId = useId();
  const tCommon = useTranslations('common');
  const { onClose, busy } = props;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && !busy && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose, busy]);

  return (
    <div
      className={`fixed inset-0 ${props.layer ?? 'z-[90]'} flex items-start justify-center overflow-y-auto bg-scrim/30 px-4 pb-6 pt-[8vh]`}
      onMouseDown={(e) => e.target === e.currentTarget && !busy && onClose()}
    >
      <div role="dialog" aria-modal="true" aria-labelledby={titleId} className={`flex max-h-[86vh] w-full flex-col ${props.width ?? 'max-w-[480px]'} rounded-xl border border-dust bg-paper shadow-2xl`}>
        <div className="flex items-center gap-3 border-b border-dust py-2.5 pl-5 pr-2.5">
          <h2 id={titleId} className="min-w-0 flex-1 py-1 font-display text-[19px] font-medium">
            {props.title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            aria-label={tCommon('close')}
            title={tCommon('close')}
            className="grid size-8 shrink-0 place-items-center rounded-md text-sage hover:bg-soft hover:text-ink disabled:opacity-40 disabled:hover:bg-transparent"
          >
            <X size={18} />
          </button>
        </div>
        {props.bare ? (
          <div className="flex min-h-0 flex-1 flex-col">{props.children}</div>
        ) : (
          <div className="flex min-h-0 flex-col gap-4 overflow-y-auto px-5 py-4">{props.children}</div>
        )}
        {props.footer && <div className="flex justify-end gap-2 border-t border-dust px-5 py-3">{props.footer}</div>}
      </div>
    </div>
  );
}
