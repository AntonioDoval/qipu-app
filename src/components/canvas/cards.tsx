'use client';

// Cards for the library on a canvas (spec §7D, step 2): an item card (a reference, source or note)
// and a highlight card (its quote and citation). Both show the item or highlight as it is now;
// double-click opens it (Board.tsx). Placed from the Add tab, by dragging or with its +.

import { useCallback } from 'react';
import { useTranslations } from 'next-intl';
import { Handle, NodeResizer, NodeToolbar, Position, type NodeProps } from '@xyflow/react';
import { useLibrary } from '@/components/library/LibraryProvider';
import { KindIcon } from '@/components/shell/KindIcon';
import { MarkdownPage } from '@/components/textReader/MarkdownPage';
import { X } from '@/components/ui/icons';
import { usePalette } from '@/components/reader/usePalette';
import type { Annotation, Item } from '@/data';
import { authorsShort } from '@/lib/format';
import { CANVAS_SIDES, cardAnnotationId, cardItemId, highlightCard, itemCard, type CanvasNode, type CanvasSide } from '@/lib/canvas';
import { useBoard } from './boardContext';
import type { CardNode } from './flow';
import { highlightColor, useCanvasFiles } from './useCanvasFiles';

/** What is dragged from the Add tab onto the board. */
export const CARD_MIME = 'application/x-qipu-card';
export type CardSource = { kind: 'item'; id: string } | { kind: 'highlight'; id: string };

/** A new card for an item or highlight at this place (its top-left corner); null if it is gone. */
export function useCardMaker() {
  const files = useCanvasFiles();
  return useCallback(
    (id: string, what: CardSource, at: { x: number; y: number }): CanvasNode | null => {
      if (what.kind === 'item') {
        const item = files.item(what.id);
        return item && !item.deletedAt ? itemCard(id, item, at, files.folders, files.untitled) : null;
      }
      const a = files.annotation(what.id);
      const item = a ? files.item(a.itemId) : undefined;
      return a && item ? highlightCard(id, a, item, at, files.color(a)) : null;
    },
    [files],
  );
}

/** "Mayer 2002" (or, for a note, nothing). */
export function itemByline(item: Pick<Item, 'kind' | 'csl' | 'year'>): string {
  if (item.kind === 'note') return '';
  return [authorsShort(item.csl), item.year].filter(Boolean).join(' ');
}

/** "Mayer 2002, p. 12". */
export function highlightPlace(item: Pick<Item, 'kind' | 'csl' | 'year' | 'title'>, a: Pick<Annotation, 'locator'>): string {
  return [itemByline(item) || item.title, a.locator?.trim()].filter(Boolean).join(', ');
}

const POSITION: Record<CanvasSide, Position> = { top: Position.Top, right: Position.Right, bottom: Position.Bottom, left: Position.Left };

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

/** The chosen card's small toolbar (its buttons) and resize handles. */
export function CardFrame(props: { selected: boolean; toolbar: React.ReactNode }) {
  return (
    <>
      <NodeResizer isVisible={props.selected} minWidth={80} minHeight={40} lineClassName="qipu-canvas-resize-line" handleClassName="qipu-canvas-resize-handle" />
      <NodeToolbar isVisible={props.selected} position={Position.Top} className="flex gap-0.5 rounded-md border border-dust bg-surface p-0.5 shadow-sm">
        {props.toolbar}
      </NodeToolbar>
      <Sides />
    </>
  );
}

export function ToolButton(props: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      title={props.label}
      aria-label={props.label}
      onClick={props.onClick}
      className="flex items-center rounded px-1.5 py-1 text-sage hover:bg-sand hover:text-ink"
    >
      {props.children}
    </button>
  );
}

const cardClass = (selected: boolean) =>
  `h-full w-full overflow-hidden rounded-lg border bg-surface text-ink shadow-sm ${selected ? 'border-accent' : 'border-dust'}`;

/** A reference, source or note on the board: its icon, title and author and year. */
export function ItemCard({ id, data, selected }: NodeProps<CardNode>) {
  const t = useTranslations('canvas');
  const board = useBoard();
  const { itemById } = useLibrary();
  const itemId = cardItemId(data.card);
  const item = itemId ? itemById(itemId) : undefined;
  const gone = !item || !!item.deletedAt;
  const byline = item ? itemByline(item) : '';
  return (
    <>
      <CardFrame
        selected={!!selected}
        toolbar={
          <ToolButton label={t('deleteCard')} onClick={() => board.remove({ nodes: [id] })}>
            <X size={14} />
          </ToolButton>
        }
      />
      <div title={gone ? undefined : t('openHint')} className={`${cardClass(!!selected)} flex flex-col gap-1 px-3 py-2 ${gone ? 'border-dashed' : ''}`}>
        {gone ? (
          <p className="text-[12.5px] text-sage">{t('itemGone', { file: String(data.card.file ?? '') })}</p>
        ) : (
          <>
            <p className="flex items-start gap-1.5 text-[13.5px] font-medium leading-snug">
              <KindIcon kind={item.kind} type={item.type} size={15} className="mt-0.5" />
              <span className="line-clamp-3">{item.title}</span>
            </p>
            {byline && <p className="truncate pl-[21px] text-[12px] text-sage">{byline}</p>}
          </>
        )}
      </div>
    </>
  );
}

/** A highlight on the board, as it is now: its color, quote (or comment) and where it is. */
export function HighlightCard({ id, data, selected }: NodeProps<CardNode>) {
  const t = useTranslations('canvas');
  const board = useBoard();
  const { itemById, annotations } = useLibrary();
  const { palette } = usePalette();
  const annotationId = cardAnnotationId(data.card);
  const a = annotations.find((x) => x.id === annotationId && !x.deletedAt);
  const item = a ? itemById(a.itemId) : undefined;
  const color = a ? highlightColor(a, palette.map((p) => p.color)) : (data.card.color ?? null);
  const words = a?.text?.replace(/\s+/g, ' ').trim() ?? '';
  return (
    <>
      <CardFrame
        selected={!!selected}
        toolbar={
          <ToolButton label={t('deleteCard')} onClick={() => board.remove({ nodes: [id] })}>
            <X size={14} />
          </ToolButton>
        }
      />
      <div title={a && item ? t('openHighlightHint') : undefined} className={`${cardClass(!!selected)} flex`}>
        <span aria-hidden className="w-1.5 shrink-0" style={color && /^#/.test(color) ? { backgroundColor: color } : undefined} />
        {a && item ? (
          <div className="flex min-w-0 flex-1 flex-col gap-1.5 px-3 py-2">
            {words ? (
              <p className={`line-clamp-[8] text-[13px] leading-snug ${a.kind === 'highlight' ? 'italic' : ''}`}>
                {a.kind === 'highlight' ? `“${words}”` : words}
              </p>
            ) : null}
            <p className="flex items-center gap-1.5 text-[12px] text-sage">
              <KindIcon kind={item.kind} type={item.type} size={12} />
              <span className="truncate">{highlightPlace(item, a)}</span>
            </p>
          </div>
        ) : (
          <div className="min-w-0 flex-1 px-3 py-2 text-[12.5px] text-sage">
            <p className="mb-1 text-[11.5px] uppercase tracking-wide text-stone">{t('highlightGone')}</p>
            <div className="qipu-canvas-card">
              <MarkdownPage text={data.card.text ?? ''} />
            </div>
          </div>
        )}
      </div>
    </>
  );
}
