'use client';

// ⌘F / Ctrl+F in an open item: its own search in the right panel, instead of the browser's (which
// misses text that is off screen: long notes, PDF pages not drawn yet, a canvas). `show` opens the
// tab with the search box; the returned ref goes on that box, which takes the cursor.

import { useEffect, useRef, useState } from 'react';
import { isFindKey } from '@/lib/shortcuts';
import { useShell } from './ShellProvider';

export function useFind(show: () => void) {
  const { panelOpen, togglePanel } = useShell();
  const box = useRef<HTMLInputElement>(null);
  /** Goes up each time the shortcut is pressed. */
  const [count, setCount] = useState(0);
  const latest = useRef({ show, panelOpen, togglePanel });
  useEffect(() => {
    latest.current = { show, panelOpen, togglePanel };
  });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!isFindKey(e) || document.querySelector('[aria-modal="true"]')) return;
      e.preventDefault();
      e.stopPropagation();
      const now = latest.current;
      if (!now.panelOpen) now.togglePanel();
      now.show();
      setCount((n) => n + 1);
    };
    // Capture: runs before a text editor can take the key.
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);
  // Once the box is there: the cursor in it, and what was searched before selected.
  useEffect(() => {
    if (!count) return;
    box.current?.focus();
    box.current?.select();
  }, [count]);

  return box;
}
