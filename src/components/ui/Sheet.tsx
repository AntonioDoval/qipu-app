'use client';

// A sheet that comes up from the bottom of a phone's screen, over a dimmed page: details, filters,
// annotations, + Add. The ✕, Escape, a tap on the dimmed page or pulling its top edge down closes it.
// It stays above the phone's keyboard (see phone/useVisibleArea.ts).

import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslations } from 'next-intl';
import { X } from './icons';

/** Pulled down this far, it closes. */
const CLOSE_AFTER = 90;

export function Sheet(props: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  /** Fixed at the foot, under the part that scrolls. */
  footer?: React.ReactNode;
  /** As tall as it can be, whatever is in it (lists that change while searching). */
  tall?: boolean;
  /** The title is only read aloud (the content has its own heading). */
  hideTitle?: boolean;
  tour?: string;
}) {
  const t = useTranslations('common');
  const titleId = useId();
  const box = useRef<HTMLElement>(null);
  const { onClose } = props;
  const [pulled, setPulled] = useState(0);
  const from = useRef<number | null>(null);

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    // Something in the sheet that asked for the keyboard (a search box) keeps it.
    if (box.current?.contains(before)) return;
    box.current?.focus({ preventScroll: true });
    return () => before?.focus?.({ preventScroll: true });
  }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // A dialog opened from the sheet takes Escape first.
      if (e.key === 'Escape' && !document.querySelector('[aria-modal="true"]:not([data-sheet])')) onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  const letGo = () => {
    if (from.current === null) return;
    from.current = null;
    if (pulled > CLOSE_AFTER) onClose();
    setPulled(0);
  };

  return createPortal(
    <div className="qipu-visible-area fixed inset-x-0 z-[60] flex flex-col justify-end">
      <button type="button" tabIndex={-1} aria-hidden onClick={onClose} className="absolute inset-0 cursor-default bg-scrim/40" />
      <section
        ref={box}
        role="dialog"
        aria-modal="true"
        data-sheet
        data-tour={props.tour}
        aria-labelledby={titleId}
        tabIndex={-1}
        // Only while pulling: a transform left on would hold in place the dialogs opened from here.
        style={pulled ? { transform: `translateY(${pulled}px)` } : undefined}
        className={`relative flex max-h-[92%] flex-col rounded-t-[18px] bg-paper text-ink shadow-2xl outline-none focus-visible:outline-none motion-safe:animate-sheet-in ${props.tall ? 'h-[92%]' : ''}`}
      >
        <div
          className="flex shrink-0 touch-none flex-col px-5 pt-2.5"
          onPointerDown={(e) => {
            if ((e.target as Element).closest('button')) return;
            from.current = e.clientY;
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => from.current !== null && setPulled(Math.max(0, e.clientY - from.current))}
          onPointerUp={letGo}
          onPointerCancel={letGo}
        >
          <span aria-hidden className="h-1 w-[38px] self-center rounded-full bg-dust" />
          <div className="flex items-center">
            <h2 id={titleId} className={props.hideTitle ? 'sr-only' : 'min-w-0 flex-1 truncate font-display text-[21px] leading-[1.45] font-semibold tracking-tight'}>
              {props.title}
            </h2>
            <button type="button" onClick={onClose} aria-label={t('close')} className="-mr-3 ml-auto grid size-11 shrink-0 place-items-center rounded-lg text-sage">
              <X size={21} />
            </button>
          </div>
        </div>
        <div className={`min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 ${props.footer ? 'pb-4' : 'qipu-safe-bottom'}`}>{props.children}</div>
        {props.footer && <div className="qipu-safe-bottom shrink-0 border-t border-sand px-5 pt-3">{props.footer}</div>}
      </section>
    </div>,
    document.body,
  );
}
