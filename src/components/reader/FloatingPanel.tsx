'use client';

// A small panel floating next to something on screen (a selection, a highlight).
// Goes below it, or above when there is no room; closes with Escape or a click outside.
// On a phone it comes up from the bottom of the screen instead (a sheet).

import { useEffect, useRef } from 'react';
import { useShell } from '@/components/shell/ShellProvider';
import { Sheet } from '@/components/ui/Sheet';
import { isOutside } from '@/components/ui/Window';

export function FloatingPanel(props: {
  anchor: DOMRect;
  onClose: () => void;
  label: string;
  width: number;
  children: React.ReactNode;
  /** Small toolbars (color dots) stay compact and do not trap clicks outside. */
  compact?: boolean;
}) {
  const box = useRef<HTMLDivElement>(null);
  const { onClose, compact } = props;
  const { narrow } = useShell();
  const asSheet = narrow && !compact;

  useEffect(() => {
    if (compact || asSheet) return;
    const onDown = (e: MouseEvent) => {
      if (box.current && isOutside(box.current, e.target)) onClose();
    };
    // Wait a tick, so the click that opened it does not close it.
    const timer = setTimeout(() => document.addEventListener('mousedown', onDown), 0);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('mousedown', onDown);
    };
  }, [onClose, compact, asSheet]);

  if (asSheet)
    return (
      <Sheet title={props.label} onClose={onClose}>
        <div className="qipu-larger flex flex-col gap-3 pt-1">{props.children}</div>
      </Sheet>
    );

  const vw = typeof window === 'undefined' ? 1200 : window.innerWidth;
  const vh = typeof window === 'undefined' ? 800 : window.innerHeight;
  const left = Math.max(8, Math.min(vw - props.width - 8, props.anchor.left + props.anchor.width / 2 - props.width / 2));
  const below = props.anchor.bottom + 8;
  const placeAbove = below > vh - (compact ? 60 : 280);
  const style: React.CSSProperties = placeAbove
    ? { left, bottom: vh - props.anchor.top + 8, width: props.width }
    : { left, top: below, width: props.width };

  return (
    <div
      ref={box}
      role="dialog"
      aria-label={props.label}
      style={style}
      className={`fixed z-[70] flex flex-col gap-2 rounded-lg border border-dust bg-surface shadow-lg ${compact ? 'p-1.5' : 'p-3'}`}
      onMouseDown={(e) => compact && e.preventDefault() /* keep the text selection */}
    >
      {props.children}
    </div>
  );
}
