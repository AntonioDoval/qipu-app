'use client';

// The arrows of a canvas: a curve between two cards' sides, with an arrowhead at the end (or at
// both ends, or none), an optional label and an optional color. Chosen, it shows its tools.

import { useTranslations } from 'next-intl';
import { BaseEdge, EdgeLabelRenderer, getBezierPath, type EdgeProps } from '@xyflow/react';
import { ArrowBothIcon, ArrowEndIcon, Minus, Pencil, X } from '@/components/ui/icons';
import { CANVAS_COLOR_KEYS, canvasColor } from '@/lib/canvas';
import { CANVAS_COLORS } from '@/lib/tokens';
import { useBoard } from './boardContext';
import type { ArrowEdge } from './flow';
import { ColorChoice, toolbarClass, ToolButton } from './tools';

const MARKER = 'qipu-canvas-arrowhead';
/** The arrowhead for an arrow's color: one per preset color, the plain one otherwise. */
const markerOf = (color: unknown) => (typeof color === 'string' && color in CANVAS_COLORS ? `url(#${MARKER}-${color})` : `url(#${MARKER})`);

/** The arrowheads, drawn once for the board. */
export function ArrowMarkers() {
  const marker = (id: string, fill: string) => (
    <marker key={id} id={id} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
      <path d="M0,0 L10,5 L0,10 z" style={{ fill }} />
    </marker>
  );
  return (
    <svg aria-hidden className="absolute h-0 w-0">
      <defs>
        {marker(MARKER, 'var(--stone)')}
        {CANVAS_COLOR_KEYS.map((key) => marker(`${MARKER}-${key}`, CANVAS_COLORS[key]))}
      </defs>
    </svg>
  );
}

/** End → both ends → no arrowheads → end. */
type Ends = 'end' | 'both' | 'none';
const endsOf = (fromEnd: unknown, toEnd: unknown): Ends => (toEnd === 'none' ? (fromEnd === 'arrow' ? 'end' : 'none') : fromEnd === 'arrow' ? 'both' : 'end');
const NEXT_ENDS: Record<Ends, { fromEnd?: 'arrow'; toEnd?: 'none' }> = {
  end: { fromEnd: 'arrow' }, // → both
  both: { toEnd: 'none' }, // → none
  none: {}, // → end
};

export function Arrow({ id, sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, data, selected }: EdgeProps<ArrowEdge>) {
  const t = useTranslations('canvas');
  const board = useBoard();
  const [path, labelX, labelY] = getBezierPath({ sourceX, sourceY, sourcePosition, targetX, targetY, targetPosition });
  const arrow = data?.arrow;
  const label = arrow?.label ?? '';
  const editing = board.editing === id;
  const color = canvasColor(arrow?.color);
  const ends = endsOf(arrow?.fromEnd, arrow?.toEnd);
  const head = markerOf(arrow?.color);
  return (
    <>
      <BaseEdge
        id={id}
        path={path}
        interactionWidth={18}
        markerEnd={arrow?.toEnd === 'none' ? undefined : head}
        markerStart={arrow?.fromEnd === 'arrow' ? head : undefined}
        style={{ stroke: color ?? (selected ? 'var(--accent)' : 'var(--stone)'), strokeWidth: selected ? 2.5 : 1.5 }}
      />
      {(label || editing || selected) && (
        <EdgeLabelRenderer>
          <div
            className="nodrag nopan pointer-events-auto absolute flex flex-col items-center gap-1"
            style={{ transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)` }}
          >
            {editing ? (
              <LabelEditor label={label} placeholder={t('labelPlaceholder')} onLabel={(v) => board.setArrowLabel(id, v)} onDone={() => board.stopEditing(id)} />
            ) : (
              label && (
                <span onDoubleClick={() => board.startEditing(id)} className="rounded bg-paper px-1.5 py-0.5 text-[12px] text-sage">
                  {label}
                </span>
              )
            )}
            {selected && !editing && (
              <span className={toolbarClass}>
                <ToolButton label={t('label')} onClick={() => board.startEditing(id)}>
                  <Pencil size={13} />
                </ToolButton>
                <ToolButton
                  label={t(ends === 'end' ? 'endsEnd' : ends === 'both' ? 'endsBoth' : 'endsNone')}
                  onClick={() => board.patchArrow(id, { fromEnd: NEXT_ENDS[ends].fromEnd, toEnd: NEXT_ENDS[ends].toEnd })}
                >
                  {ends === 'end' ? <ArrowEndIcon size={13} /> : ends === 'both' ? <ArrowBothIcon size={13} /> : <Minus size={13} />}
                </ToolButton>
                <ColorChoice value={arrow?.color} onChange={(c) => board.patchArrow(id, { color: c ?? undefined })} />
                <ToolButton label={t('deleteArrow')} onClick={() => board.remove({ edges: [id] })}>
                  <X size={13} />
                </ToolButton>
              </span>
            )}
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  );
}

function LabelEditor(props: { label: string; placeholder: string; onLabel: (label: string) => void; onDone: () => void }) {
  return (
    <input
      autoFocus
      value={props.label}
      placeholder={props.placeholder}
      aria-label={props.placeholder}
      onChange={(e) => props.onLabel(e.target.value)}
      onBlur={props.onDone}
      onKeyDown={(e) => (e.key === 'Enter' || e.key === 'Escape') && e.currentTarget.blur()}
      className="w-40 rounded border border-accent bg-surface px-1.5 py-0.5 text-center text-[12px] text-ink outline-none"
    />
  );
}
