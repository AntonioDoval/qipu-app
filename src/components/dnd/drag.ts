'use client';

// Dragging things inside Qipu (decided 2026-12-17): items, tags and projects, with the browser's
// own drag and drop (no library). What is being dragged is kept here while the drag lasts, because
// the browser only lets a drop target read the data at the drop itself; during the drag it shows
// only the data's types, which is how a target knows a Qipu drag from files or text.
// Dragging is a shortcut: every drop has a button or menu that does the same (touch screens and
// keyboards use those).

import { useEffect, useRef, useState } from 'react';

export type DragPayload =
  /** Items from the library list or the sidebar; `projectId`: the project they were shown in (for ⌥ move); `trash`: from the Trash. */
  | { kind: 'items'; ids: string[]; projectId: string | null; trash: boolean }
  | { kind: 'tag'; path: string }
  | { kind: 'project'; id: string };

const TYPE = 'application/x-qipu';
let current: DragPayload | null = null;

/** Start dragging: remembers what, and shows a small label under the pointer ("3 items", "#andes"). */
export function startDrag(e: React.DragEvent, payload: DragPayload, label: string) {
  current = payload;
  e.dataTransfer.effectAllowed = 'copyMove';
  e.dataTransfer.setData(TYPE, payload.kind);
  const ghost = document.createElement('div');
  ghost.textContent = label;
  ghost.className =
    'fixed left-0 top-[-200px] max-w-[260px] truncate rounded-full bg-ink px-3 py-1 font-body text-[13px] text-paper shadow-lg';
  document.body.appendChild(ghost);
  e.dataTransfer.setDragImage(ghost, -10, -6);
  setTimeout(() => ghost.remove(), 0);
  window.addEventListener('dragend', endDrag, { once: true });
}

function endDrag() {
  current = null;
}

/** What is being dragged, if it is a Qipu drag. */
function dragged(e: React.DragEvent): DragPayload | null {
  return [...e.dataTransfer.types].includes(TYPE) ? current : null;
}

/** ⌥ Option (Alt) held: move rather than add. */
export const wantsMove = (e: React.DragEvent) => e.altKey;

/**
 * Makes an element a drop target for some kinds of drag. `over` is true while an accepted drag is
 * over it (for highlighting); `onLinger` runs when a drag rests on it for a moment (to open a
 * closed project or section).
 */
export function useDropTarget(options: {
  accept: (p: DragPayload) => boolean;
  onDrop: (p: DragPayload, e: React.DragEvent) => void;
  onLinger?: () => void;
  /** The cursor's badge: "move" (default "copy", the plus sign). */
  effect?: (p: DragPayload, e: React.DragEvent) => 'copy' | 'move';
}) {
  const [over, setOver] = useState(false);
  const depth = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const opts = useRef(options);
  useEffect(() => {
    opts.current = options;
  });

  const reset = () => {
    depth.current = 0;
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    setOver(false);
  };

  // A drag that ends anywhere else (Escape, a drop elsewhere) clears the highlight.
  useEffect(() => {
    if (!over) return;
    window.addEventListener('dragend', reset);
    window.addEventListener('drop', reset);
    return () => {
      window.removeEventListener('dragend', reset);
      window.removeEventListener('drop', reset);
    };
  }, [over]);

  const accepted = (e: React.DragEvent) => {
    const p = dragged(e);
    return p && opts.current.accept(p) ? p : null;
  };

  return {
    over,
    props: {
      onDragEnter: (e: React.DragEvent) => {
        if (!accepted(e)) return;
        e.preventDefault();
        depth.current += 1;
        if (depth.current === 1) {
          setOver(true);
          const linger = opts.current.onLinger;
          if (linger) timer.current = setTimeout(linger, 700);
        }
      },
      onDragOver: (e: React.DragEvent) => {
        const p = accepted(e);
        if (!p) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = opts.current.effect?.(p, e) ?? 'copy';
      },
      onDragLeave: (e: React.DragEvent) => {
        if (!accepted(e)) return;
        depth.current = Math.max(0, depth.current - 1);
        if (depth.current === 0) reset();
      },
      onDrop: (e: React.DragEvent) => {
        const p = accepted(e);
        if (!p) return;
        e.preventDefault();
        e.stopPropagation();
        reset();
        endDrag();
        opts.current.onDrop(p, e);
      },
      'data-drop-over': over || undefined,
    },
  };
}
