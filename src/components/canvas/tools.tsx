'use client';

// Small pieces every card and arrow of a canvas uses: the dots to draw arrows from, the chosen
// card's frame (resize handles and toolbar), toolbar buttons and the color choice.

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Handle, NodeResizer, NodeToolbar, Position } from '@xyflow/react';
import { Palette, X } from '@/components/ui/icons';
import { CANVAS_COLOR_KEYS, CANVAS_SIDES, canvasColor, type CanvasSide } from '@/lib/canvas';
import { CANVAS_COLORS } from '@/lib/tokens';
import { useBoard } from './boardContext';

const POSITION: Record<CanvasSide, Position> = { top: Position.Top, right: Position.Right, bottom: Position.Bottom, left: Position.Left };

export const toolbarClass = 'flex flex-wrap items-center gap-0.5 rounded-md border border-dust bg-surface p-0.5 shadow-sm';

/** A dot on each side of a card, to draw arrows from and to. */
export function Sides() {
  return (
    <>
      {CANVAS_SIDES.map((side) => (
        <Handle key={side} id={side} type="source" position={POSITION[side]} className="qipu-canvas-handle" />
      ))}
    </>
  );
}

/** The chosen card's resize handles and small toolbar, and its dots. */
export function CardFrame(props: {
  selected: boolean;
  toolbar: React.ReactNode;
  showToolbar?: boolean;
  /** Item and highlight cards keep their size. */
  resizable?: boolean;
  /** A group's toolbar goes inside its frame, top right: above it, it would often be off the board. */
  toolbarInside?: boolean;
  minWidth?: number;
  minHeight?: number;
}) {
  const { readOnly } = useBoard();
  if (readOnly) return <Sides />;
  return (
    <>
      <NodeResizer
        isVisible={props.selected && props.resizable !== false}
        minWidth={props.minWidth ?? 80}
        minHeight={props.minHeight ?? 40}
        lineClassName="qipu-canvas-resize-line"
        handleClassName="qipu-canvas-resize-handle"
      />
      {/* Above everything: React Flow layers it just above its card, so a group's (which lies
          behind the cards) would be under them. */}
      <NodeToolbar
        isVisible={props.selected && props.showToolbar !== false}
        position={Position.Top}
        align={props.toolbarInside ? 'end' : 'center'}
        offset={props.toolbarInside ? -36 : 10}
        className={`${toolbarClass} ${props.toolbarInside ? '-translate-x-1.5' : ''}`}
        style={{ zIndex: 1000 }}
      >
        {props.toolbar}
      </NodeToolbar>
      <Sides />
    </>
  );
}

export function ToolButton(props: { label: string; onClick: () => void; pressed?: boolean; children: React.ReactNode }) {
  return (
    <button
      type="button"
      title={props.label}
      aria-label={props.label}
      aria-pressed={props.pressed}
      onClick={props.onClick}
      className="flex items-center rounded px-1.5 py-1 text-sage hover:bg-sand hover:text-ink aria-pressed:bg-sand aria-pressed:text-ink"
    >
      {props.children}
    </button>
  );
}

/** The palette button; open, the six colors and "no color". Saved as JSON Canvas's presets "1"–"6". */
export function ColorChoice(props: { value: unknown; onChange: (color: string | null) => void }) {
  const t = useTranslations('canvas');
  const [open, setOpen] = useState(false);
  const current = typeof props.value === 'string' ? props.value : null;
  const shown = canvasColor(current);
  return (
    <>
      <ToolButton label={t('color')} pressed={open} onClick={() => setOpen((o) => !o)}>
        <Palette size={14} style={shown ? { color: shown } : undefined} />
      </ToolButton>
      {open && (
        <span role="group" aria-label={t('color')} className="flex items-center gap-1 px-1">
          {CANVAS_COLOR_KEYS.map((key) => (
            <button
              key={key}
              type="button"
              aria-label={t(`color${key}`)}
              title={t(`color${key}`)}
              aria-pressed={current === key}
              onClick={() => {
                props.onChange(key);
                setOpen(false);
              }}
              className="h-4 w-4 rounded-full border border-surface outline-none ring-accent aria-pressed:ring-2 hover:scale-110"
              style={{ backgroundColor: CANVAS_COLORS[key] }}
            />
          ))}
          <button
            type="button"
            aria-label={t('noColor')}
            title={t('noColor')}
            onClick={() => {
              props.onChange(null);
              setOpen(false);
            }}
            className="flex h-4 w-4 items-center justify-center rounded-full border border-dust text-stone hover:text-ink"
          >
            <X size={10} />
          </button>
        </span>
      )}
    </>
  );
}

/** A card's look with its color: the color as border, lightly tinting the background. */
export function tinted(color: unknown, amount = 12): React.CSSProperties | undefined {
  const c = canvasColor(color);
  return c ? { borderColor: c, backgroundColor: `color-mix(in srgb, ${c} ${amount}%, var(--surface))` } : undefined;
}
