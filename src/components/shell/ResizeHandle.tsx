'use client';

// Side panels can be made wider or narrower by dragging their inner edge (double-click: back to
// the default). Widths have a minimum and maximum and are remembered in this browser.

import { useCallback, useRef } from 'react';
import { useStored } from '@/lib/useStored';

export interface PanelSize {
  key: string;
  initial: number;
  min: number;
  max: number;
}

export const LEFT_PANEL: PanelSize = { key: 'qipu.width.left', initial: 268, min: 200, max: 420 };
export const RIGHT_PANEL: PanelSize = { key: 'qipu.width.right', initial: 330, min: 260, max: 520 };

const clamp = (v: number, { min, max }: PanelSize) => Math.min(max, Math.max(min, Math.round(v)));

/** The panel's width, and a way to set it (kept within its limits). */
export function usePanelWidth(size: PanelSize): [number, (w: number) => void] {
  const [stored, setStored] = useStored<number>(size.key, size.initial);
  const width = clamp(Number.isFinite(stored) ? stored : size.initial, size);
  const set = useCallback((w: number) => setStored(clamp(w, size)), [setStored, size]);
  return [width, set];
}

/**
 * The thin strip on a panel's inner edge. `edge`: which side of the panel it sits on
 * ('right' for the left sidebar, 'left' for the right panel).
 */
export function ResizeHandle(props: { edge: 'left' | 'right'; width: number; onWidth: (w: number) => void; initial: number; label: string }) {
  const drag = useRef<{ startX: number; startWidth: number } | null>(null);
  const sign = props.edge === 'right' ? 1 : -1;

  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label={props.label}
      title={props.label}
      tabIndex={0}
      onPointerDown={(e) => {
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        drag.current = { startX: e.clientX, startWidth: props.width };
        document.body.classList.add('qipu-resizing');
      }}
      onPointerMove={(e) => {
        if (!drag.current) return;
        props.onWidth(drag.current.startWidth + sign * (e.clientX - drag.current.startX));
      }}
      onPointerUp={(e) => {
        drag.current = null;
        document.body.classList.remove('qipu-resizing');
        if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
      }}
      onDoubleClick={() => props.onWidth(props.initial)}
      onKeyDown={(e) => {
        // Keyboard: arrows resize by 16 px.
        if (e.key === 'ArrowLeft') props.onWidth(props.width - 16 * sign);
        if (e.key === 'ArrowRight') props.onWidth(props.width + 16 * sign);
      }}
      className={`group absolute inset-y-0 z-20 w-2 cursor-col-resize ${props.edge === 'right' ? '-right-1' : '-left-1'}`}
    >
      <span className="absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-accent2 opacity-0 transition-opacity group-hover:opacity-60 group-focus-visible:opacity-60" />
    </div>
  );
}
