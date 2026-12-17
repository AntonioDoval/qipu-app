// Between a canvas as it is saved (JSON Canvas, see lib/canvas.ts) and as the board shows it (React
// Flow's nodes and edges). Each card and arrow carries its saved form in `data`, so fields the board
// does not use (colors, kinds of card shown later, fields other apps wrote) come back unchanged.

import type { Edge, Node } from '@xyflow/react';
import { cardAnnotationId, cardItemId, CANVAS_SIDES, HIGHLIGHT_CARD, ITEM_CARD, QIPU_FREE, type CanvasData, type CanvasEdge, type CanvasNode, type CanvasSide } from '@/lib/canvas';

export type CardData = { card: CanvasNode };
export type ArrowData = { arrow: CanvasEdge };
export type CardNode = Node<CardData>;
export type ArrowEdge = Edge<ArrowData>;

/**
 * How the board draws a card: a highlight card (text tied to a highlight), free text or a text
 * card, an item card (a file card tied to an item), a group, a web link; other kinds (a file card
 * from another app) as a frame.
 */
export const cardKind = (card: CanvasNode) =>
  cardAnnotationId(card)
    ? 'highlight'
    : card.type === 'text'
      ? card[QIPU_FREE] === true
        ? 'free'
        : 'text'
      : cardItemId(card)
        ? 'item'
        : card.type === 'group'
          ? 'group'
          : card.type === 'link'
            ? 'link'
            : 'other';

/** Item and highlight cards: a fixed width, and as tall as their text (measured by the board). */
const FIXED_WIDTH: Record<string, number> = { item: ITEM_CARD.width, highlight: HIGHLIGHT_CARD.width };

export function toCardNode(card: CanvasNode): CardNode {
  const type = cardKind(card);
  const fixed = FIXED_WIDTH[type];
  return {
    id: card.id,
    type,
    position: { x: card.x, y: card.y },
    width: fixed ?? card.width,
    ...(fixed ? {} : { height: card.height }),
    data: { card },
    // groups lie behind the cards inside them
    zIndex: card.type === 'group' ? -1 : 0,
  };
}

const sideOf = (handle: string | null | undefined): CanvasSide | undefined =>
  CANVAS_SIDES.includes(handle as CanvasSide) ? (handle as CanvasSide) : undefined;

export function toArrowEdge(arrow: CanvasEdge): ArrowEdge {
  return {
    id: arrow.id,
    type: 'arrow',
    source: arrow.fromNode,
    target: arrow.toNode,
    sourceHandle: arrow.fromSide ?? null,
    targetHandle: arrow.toSide ?? null,
    data: { arrow },
  };
}

export function toFlow(data: CanvasData): { nodes: CardNode[]; edges: ArrowEdge[] } {
  return { nodes: data.nodes.map(toCardNode), edges: data.edges.map(toArrowEdge) };
}

/** The board as it is saved: places and sizes as whole numbers, sides from the handles used. */
export function fromFlow(nodes: CardNode[], edges: ArrowEdge[]): CanvasData {
  const ids = new Set(nodes.map((n) => n.id));
  return {
    nodes: nodes.map((n) => {
      const card = n.data.card;
      return {
        ...card,
        x: Math.round(n.position.x),
        y: Math.round(n.position.y),
        width: Math.round(n.width ?? n.measured?.width ?? card.width),
        height: Math.round(n.height ?? n.measured?.height ?? card.height),
      };
    }),
    edges: edges
      .filter((e) => ids.has(e.source) && ids.has(e.target))
      .map((e) => {
        const rest: Partial<CanvasEdge> = { ...e.data?.arrow };
        delete rest.fromSide;
        delete rest.toSide;
        const fromSide = sideOf(e.sourceHandle);
        const toSide = sideOf(e.targetHandle);
        return {
          ...rest,
          id: e.id,
          fromNode: e.source,
          toNode: e.target,
          ...(fromSide ? { fromSide } : {}),
          ...(toSide ? { toSide } : {}),
        } as CanvasEdge;
      }),
  };
}

/** The side facing the other way, for a card made at the end of a new arrow. */
export const oppositeSide: Record<CanvasSide, CanvasSide> = { top: 'bottom', bottom: 'top', left: 'right', right: 'left' };
