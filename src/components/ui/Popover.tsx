'use client';

// A button that opens a small panel; closes on outside click or Escape. The panel stays inside
// what can show it (the window, and a scrolling side panel that would cut it off): it narrows to
// fit and shifts sideways when needed.

import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { isOutside } from './Window';

const MARGIN = 8;

/** The visible area for an element: the window, narrowed by every ancestor that clips its content. */
function visibleArea(el: HTMLElement): { left: number; right: number } {
  let left = 0;
  let right = document.documentElement.clientWidth;
  for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
    const style = getComputedStyle(p);
    if (style.overflowX !== 'visible' || style.overflowY !== 'visible') {
      const r = p.getBoundingClientRect();
      left = Math.max(left, r.left);
      right = Math.min(right, r.right);
    }
  }
  return { left, right };
}

export function Popover(props: {
  button: (open: boolean) => React.ReactNode;
  buttonClassName?: string;
  buttonLabel?: string;
  align?: 'left' | 'right';
  placement?: 'below' | 'above';
  panelClassName?: string;
  /** Greyed out: the button does nothing (and an open panel closes). */
  disabled?: boolean;
  /** Tooltip on the button. */
  title?: string;
  children: React.ReactNode | ((close: () => void) => React.ReactNode);
}) {
  const [isOpen, setOpen] = useState(false);
  const open = isOpen && !props.disabled;
  const box = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const id = useId();

  // Keep the open panel inside the visible area (before it is painted, so it never jumps).
  useLayoutEffect(() => {
    const el = panel.current;
    if (!open || !el) return;
    el.style.maxWidth = '';
    el.style.transform = '';
    const area = visibleArea(el);
    const room = area.right - area.left - 2 * MARGIN;
    if (el.offsetWidth > room) el.style.maxWidth = `${Math.max(room, 160)}px`;
    const r = el.getBoundingClientRect();
    const shift = r.left < area.left + MARGIN ? area.left + MARGIN - r.left : r.right > area.right - MARGIN ? area.right - MARGIN - r.right : 0;
    if (shift) el.style.transform = `translateX(${shift}px)`;
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (box.current && isOutside(box.current, e.target)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const close = () => setOpen(false);
  const position = `${props.align === 'right' ? 'right-0' : 'left-0'} ${props.placement === 'above' ? 'bottom-full mb-2' : 'top-full mt-1.5'}`;

  return (
    <div ref={box} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        disabled={props.disabled}
        title={props.title}
        aria-expanded={open}
        aria-controls={id}
        aria-label={props.buttonLabel}
        className={props.buttonClassName}
      >
        {props.button(open)}
      </button>
      {open && (
        <div
          ref={panel}
          id={id}
          role="dialog"
          className={`absolute z-50 rounded-lg border border-dust bg-surface p-3 shadow-lg ${position} ${props.panelClassName ?? ''}`}
        >
          {typeof props.children === 'function' ? props.children(close) : props.children}
        </div>
      )}
    </div>
  );
}
