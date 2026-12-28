'use client';

// What every window over the page shares (Modal, Sheet): it is drawn at the end of the page, outside
// the part of the screen that opened it, so nothing there can cover it or cut it off. All windows are
// on the same level, so the one opened last is always on top: no window needs a level of its own.
// Escape goes only to the one on top.

import { createContext, useContext, useEffect } from 'react';
import { createPortal } from 'react-dom';

/** Over everything in the page. Only "Opening…" and the short messages at the foot go higher. */
const LEVEL = 'z-[90]';

export function Window(props: { className: string; onMouseDown?: React.MouseEventHandler; children: React.ReactNode }) {
  return createPortal(
    <div data-window className={`fixed ${LEVEL} text-ink ${props.className}`} onMouseDown={props.onMouseDown}>
      {props.children}
    </div>,
    document.body,
  );
}

const windowOf = (el: Element | null) => el?.closest('[data-window]') ?? null;

/** Escape, for the window `box` is in: only when no other was opened over it. */
export function useWindowEscape(box: React.RefObject<HTMLElement | null>, onEscape: () => void, off = false) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented || !box.current) return;
      if ([...document.querySelectorAll('[data-window]')].at(-1) !== windowOf(box.current)) return;
      // Taken: the window under this one, on top once this one closes, leaves it alone.
      e.preventDefault();
      if (!off) onEscape();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [box, onEscape, off]);
}

/** A click outside `box` that should close it: not one in a window opened over it. */
export function isOutside(box: HTMLElement, target: EventTarget | null): boolean {
  if (!(target instanceof Element) || box.contains(target)) return false;
  const over = windowOf(target);
  return !over || over.contains(box);
}

/** Inside a phone's sheet: a window opened from there keeps its larger words and fields. */
export const InSheet = createContext(false);
export const useInSheet = () => useContext(InSheet);
