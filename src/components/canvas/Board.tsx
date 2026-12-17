'use client';

// The board of a canvas (spec §7D): cards (text, free text, items, highlights, web links) joined by
// arrows with an optional label, and groups (labelled frames) behind them. Double-click the board to
// choose a new card (free text, a text card, or something from the library);
// drag from the dot on a card's edge to another card for an arrow (or to empty space, for a new card
// at its end). Pasting a web address makes a link card, other text a text card. Dragging a group
// moves the cards inside it. Deleting shows Undo. Drawn with React Flow; what it shows is turned
// back into JSON Canvas (flow.ts) whenever it changes.

import '@xyflow/react/dist/base.css';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import {
  Background,
  BackgroundVariant,
  ConnectionMode,
  ReactFlow,
  useReactFlow,
  type Connection,
  type OnConnectEnd,
  type OnEdgesChange,
  type OnNodeDrag,
  type OnNodesChange,
  type OnDelete,
} from '@xyflow/react';
import { FitView, GroupIcon, Link2, Plus, ZoomIn, ZoomOut } from '@/components/ui/icons';
import { useToast } from '@/components/ui/Toaster';
import { useLibrary } from '@/components/library/LibraryProvider';
import {
  CANVAS_SIDES,
  cardAnnotationId,
  cardItemId,
  FREE_TEXT,
  GROUP,
  groupAround,
  insideGroup,
  LINK_CARD,
  newCanvasId,
  QIPU_FREE,
  TEXT_CARD,
  webAddress,
  type CanvasData,
  type CanvasEdge,
  type CanvasNode,
  type CanvasSide,
} from '@/lib/canvas';
import { LibraryList } from './AddPanel';
import { Arrow, ArrowMarkers } from './arrows';
import { BoardContext, type BoardApi } from './boardContext';
import { NewCardDialog } from './NewCardDialog';
import { CARD_MIME, FreeTextCard, GroupCard, HighlightCard, ItemCard, LinkCard, openLink, OtherCard, TextCard, useCardMaker, type CardSource } from './cards';
import { fromFlow, oppositeSide, toArrowEdge, toCardNode, toFlow, type ArrowEdge, type CardNode } from './flow';

const asSide = (v: string | null | undefined): CanvasSide | undefined => (CANVAS_SIDES.includes(v as CanvasSide) ? (v as CanvasSide) : undefined);

const nodeTypes = { text: TextCard, free: FreeTextCard, other: OtherCard, item: ItemCard, highlight: HighlightCard, group: GroupCard, link: LinkCard };
const edgeTypes = { arrow: Arrow };

/** A card's place and size as the board has them now. */
const boxOf = (n: CardNode) => ({
  x: n.position.x,
  y: n.position.y,
  width: n.width ?? n.measured?.width ?? n.data.card.width,
  height: n.height ?? n.measured?.height ?? n.data.card.height,
});

/** Fields set to undefined are taken out. */
function patched<T extends Record<string, unknown>>(value: T, patch: Record<string, unknown>): T {
  const out: Record<string, unknown> = { ...value, ...patch };
  for (const [key, v] of Object.entries(patch)) if (v === undefined) delete out[key];
  return out as T;
}

export function Board(props: {
  initial: CanvasData;
  onChange: (data: CanvasData) => void;
  header: React.ReactNode;
  status: React.ReactNode;
  /** Filled with the board's way to place an item or highlight in the middle of the view (the Add tab's +). */
  adderRef?: React.RefObject<((what: CardSource) => void) | null>;
  /** For the new-card dialog's library list: this canvas, and what is on it already. */
  canvasId: string;
  placed: { items: ReadonlySet<string>; highlights: ReadonlySet<string> };
}) {
  const t = useTranslations('canvas');
  const router = useRouter();
  const makeCard = useCardMaker();
  const tCommon = useTranslations('common');
  const { toast } = useToast();
  const lib = useLibrary();
  const flow = useReactFlow<CardNode, ArrowEdge>();
  const [start] = useState(() => toFlow(props.initial));
  const [nodes, setNodes] = useState<CardNode[]>(start.nodes);
  const [edges, setEdges] = useState<ArrowEdge[]>(start.edges);
  const [editing, setEditing] = useState<string | null>(null);
  /** Where a double-click on empty board asked for a new card (the dialog is open). */
  const [newCardAt, setNewCardAt] = useState<{ x: number; y: number } | null>(null);
  const current = useRef({ nodes, edges });
  useLayoutEffect(() => {
    current.current = { nodes, edges };
  });

  // Tell the canvas whenever what would be saved changes (not when only the selection does).
  const sent = useRef(JSON.stringify(fromFlow(start.nodes, start.edges)));
  const { onChange } = props;
  useEffect(() => {
    const data = fromFlow(nodes, edges);
    const json = JSON.stringify(data);
    if (json === sent.current) return;
    sent.current = json;
    onChange(data);
  }, [nodes, edges, onChange]);

  const onNodesChange = useCallback<OnNodesChange<CardNode>>((changes) => setNodes((ns) => changes.applyTo(ns)), []);
  const onEdgesChange = useCallback<OnEdgesChange<ArrowEdge>>((changes) => setEdges((es) => changes.applyTo(es)), []);

  const takenIds = () => [...current.current.nodes.map((n) => n.id), ...current.current.edges.map((e) => e.id)];

  /** Add a card, chosen alone (a group goes first, behind the rest); optionally ready to write in. */
  const addNode = (card: CanvasNode, edit: boolean) => {
    const node = { ...toCardNode(card), selected: true };
    setNodes((ns) => {
      const others = ns.map((n) => (n.selected ? { ...n, selected: false } : n));
      return card.type === 'group' ? [node, ...others] : [...others, node];
    });
    setEdges((es) => es.map((e) => (e.selected ? { ...e, selected: false } : e)));
    if (edit) setEditing(card.id);
  };

  /** A new text card (or free text) at this place (its top-left corner), selected and, if empty, ready to write in. */
  const addCard = (x: number, y: number, text = '', free = false): string => {
    const size = free ? FREE_TEXT : TEXT_CARD;
    const card: CanvasNode = { id: newCanvasId(takenIds()), type: 'text', x: Math.round(x), y: Math.round(y), ...size, text, ...(free ? { [QIPU_FREE]: true } : {}) };
    addNode(card, !text);
    return card.id;
  };

  const addArrow = (fromNode: string, fromSide: CanvasSide | undefined, toNode: string, toSide: CanvasSide | undefined) => {
    if (fromNode === toNode) return;
    const arrow = { id: newCanvasId(takenIds()), fromNode, toNode, ...(fromSide ? { fromSide } : {}), ...(toSide ? { toSide } : {}) };
    setEdges((es) => [...es, toArrowEdge(arrow)]);
  };

  const onConnect = (c: Connection) => addArrow(c.source, asSide(c.sourceHandle), c.target, asSide(c.targetHandle));

  // An arrow let go away from a dot: onto a card, it joins that card at its nearest side; onto empty
  // board, a new card is made there, joined to it.
  const onConnectEnd: OnConnectEnd = (event, state) => {
    if (state.isValid || !state.fromNode) return;
    const point = 'changedTouches' in event ? event.changedTouches[0] : event;
    if (!point) return;
    const at = flow.screenToFlowPosition({ x: point.clientX, y: point.clientY });
    if (Math.hypot(at.x - state.from.x, at.y - state.from.y) < 24) return;
    const fromSide = asSide(state.fromHandle?.id);
    const onCard = (event.target as Element | null)?.closest?.('.react-flow__node')?.getAttribute('data-id');
    const target = onCard ? current.current.nodes.find((n) => n.id === onCard) : undefined;
    if (target) return addArrow(state.fromNode.id, fromSide, target.id, nearestSide(target, at));
    const toSide = oppositeSide[fromSide ?? 'right'];
    const { width: w, height: h } = TEXT_CARD;
    const corner = {
      left: { x: at.x, y: at.y - h / 2 },
      right: { x: at.x - w, y: at.y - h / 2 },
      top: { x: at.x - w / 2, y: at.y },
      bottom: { x: at.x - w / 2, y: at.y - h },
    }[toSide];
    const id = addCard(corner.x, corner.y);
    addArrow(state.fromNode.id, fromSide, id, toSide);
  };

  const onDelete: OnDelete<CardNode, ArrowEdge> = ({ nodes: gone, edges: goneEdges }) => {
    const count = gone.length + goneEdges.filter((e) => !gone.some((n) => n.id === e.source || n.id === e.target)).length;
    if (!count) return;
    toast(t('deleted', { count }), {
      label: tCommon('undo'),
      onClick: () => {
        setNodes((ns) => [...ns, ...gone.filter((n) => !ns.some((x) => x.id === n.id)).map((n) => ({ ...n, selected: false }))]);
        setEdges((es) => [...es, ...goneEdges.filter((e) => !es.some((x) => x.id === e.id)).map((e) => ({ ...e, selected: false }))]);
      },
    });
  };

  const api = useMemo<BoardApi>(
    () => ({
      editing,
      startEditing: setEditing,
      stopEditing: (id) => {
        setEditing((e) => (e === id ? null : e));
        // A card left empty, with no arrows, goes away (a double-click by mistake leaves nothing behind).
        // So does a link card left without an address.
        // (Checked on the latest cards: a change made just before, such as the address, counts.)
        const joined = current.current.edges.some((e) => e.source === id || e.target === id);
        if (joined) return;
        setNodes((ns) => {
          const card = ns.find((n) => n.id === id);
          const empty =
            ((card?.type === 'text' || card?.type === 'free') && !(card.data.card.text ?? '').trim()) || (card?.type === 'link' && !webAddress(String(card.data.card.url ?? '')));
          return empty ? ns.filter((n) => n.id !== id) : ns;
        });
      },
      patchCard: (id, patch) =>
        setNodes((ns) => ns.map((n) => (n.id === id ? { ...n, data: { card: patched(n.data.card, patch) } } : n))),
      patchArrow: (id, patch) =>
        setEdges((es) => es.map((e) => (e.id === id && e.data ? { ...e, data: { arrow: patched(e.data.arrow, patch) } } : e))),
      setCardText: (id, text) => setNodes((ns) => ns.map((n) => (n.id === id ? { ...n, data: { card: { ...n.data.card, text } } } : n))),
      setArrowLabel: (id, label) =>
        setEdges((es) =>
          es.map((e) => {
            if (e.id !== id || !e.data) return e;
            const arrow: CanvasEdge = { ...e.data.arrow, label };
            if (!label) delete arrow.label;
            return { ...e, data: { arrow } };
          }),
        ),
      remove: ({ nodes: n = [], edges: e = [] }) => void flow.deleteElements({ nodes: n.map((id) => ({ id })), edges: e.map((id) => ({ id })) }),
    }),
    [editing, flow],
  );

  const wrapper = useRef<HTMLDivElement>(null);
  /** The top-left corner for a card of this size in the middle of the view (a little apart from the last one). */
  const inView = (size: { width: number; height: number }) => {
    const box = wrapper.current?.getBoundingClientRect();
    const middle = box ? flow.screenToFlowPosition({ x: box.left + box.width / 2, y: box.top + box.height / 2 }) : { x: 0, y: 0 };
    const shift = (current.current.nodes.length % 6) * 24;
    return { x: middle.x - size.width / 2 + shift, y: middle.y - size.height / 2 + shift };
  };
  const addInView = () => {
    const at = inView(TEXT_CARD);
    addCard(at.x, at.y);
  };

  /** A group around the chosen cards (or, with none chosen, an empty one in the view), its label ready to write. */
  const addGroup = () => {
    const chosen = current.current.nodes.filter((n) => n.selected && n.type !== 'group').map(boxOf);
    const box = groupAround(chosen) ?? { ...inView(GROUP), width: GROUP.width, height: GROUP.height };
    const card: CanvasNode = {
      id: newCanvasId(takenIds()),
      type: 'group',
      x: Math.round(box.x),
      y: Math.round(box.y),
      width: Math.round(box.width),
      height: Math.round(box.height),
    };
    addNode(card, true);
  };

  /** A link card in the view (or at this place), with this address, or ready to type one. */
  const addLink = (url = '', at?: { x: number; y: number }) => {
    const corner = at ?? inView(LINK_CARD);
    const card: CanvasNode = { id: newCanvasId(takenIds()), type: 'link', x: Math.round(corner.x), y: Math.round(corner.y), ...LINK_CARD, url };
    addNode(card, !url);
  };

  // Pasting on the board (not while writing): a web address makes a link card, other text a text card.
  const pasteRef = useRef<(text: string) => void>(() => undefined);
  useLayoutEffect(() => {
    pasteRef.current = (text) => {
      const url = webAddress(text);
      if (url) return addLink(url);
      const at = inView(TEXT_CARD);
      addCard(at.x, at.y, text.trim());
    };
  });
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const box = wrapper.current;
      const focus = document.activeElement;
      // Only when the board (or nothing in particular) has the focus, never while typing somewhere.
      if (!box || (focus && focus !== document.body && !box.contains(focus))) return;
      if (focus?.closest('input, textarea, [contenteditable="true"]')) return;
      const text = e.clipboardData?.getData('text/plain') ?? '';
      if (!text.trim()) return;
      e.preventDefault();
      pasteRef.current(text);
    };
    document.addEventListener('paste', onPaste);
    return () => document.removeEventListener('paste', onPaste);
  }, []);

  // Dragging a group moves the cards wholly inside it (where it was when the drag began).
  const carried = useRef<{ group: string; from: { x: number; y: number }; cards: Map<string, { x: number; y: number }> } | null>(null);
  const onNodeDragStart: OnNodeDrag<CardNode> = (_, node) => {
    if (node.type !== 'group') return (carried.current = null);
    const group = boxOf(node);
    const cards = new Map<string, { x: number; y: number }>();
    for (const n of current.current.nodes) {
      if (n.id === node.id || n.selected) continue; // chosen cards already move with it
      if (insideGroup(boxOf(n), group)) cards.set(n.id, { ...n.position });
    }
    carried.current = { group: node.id, from: { ...node.position }, cards };
  };
  const onNodeDrag: OnNodeDrag<CardNode> = (_, node) => {
    const c = carried.current;
    if (!c || c.group !== node.id || !c.cards.size) return;
    const dx = node.position.x - c.from.x;
    const dy = node.position.y - c.from.y;
    setNodes((ns) => ns.map((n) => {
      const start = c.cards.get(n.id);
      return start ? { ...n, position: { x: start.x + dx, y: start.y + dy } } : n;
    }));
  };
  const onNodeDragStop: OnNodeDrag<CardNode> = (event, node) => {
    onNodeDrag(event, node, []);
    carried.current = null;
  };

  /** An item or highlight card, centred on this place (or in the middle of the view), chosen. */
  const place = (what: CardSource, center?: { x: number; y: number }) => {
    const card = makeCard(newCanvasId(takenIds()), what, { x: 0, y: 0 });
    if (!card) return;
    const at = center ? { x: center.x - card.width / 2, y: center.y - card.height / 2 } : inView(card);
    const placed = { ...card, x: Math.round(at.x), y: Math.round(at.y) };
    setNodes((ns) => [...ns.map((n) => (n.selected ? { ...n, selected: false } : n)), { ...toCardNode(placed), selected: true }]);
    setEdges((es) => es.map((e) => (e.selected ? { ...e, selected: false } : e)));
  };
  const pickNew = (what: CardSource, at: { x: number; y: number }) => {
    setNewCardAt(null);
    place(what, at);
  };
  const placeRef = useRef(place);
  useLayoutEffect(() => {
    placeRef.current = place;
  });
  const { adderRef } = props;
  useLayoutEffect(() => {
    if (!adderRef) return;
    adderRef.current = (what) => placeRef.current(what);
    return () => {
      adderRef.current = null;
    };
  }, [adderRef]);

  /**
   * Double-click: write in a text card or free text; open an item card's item, a highlight in its
   * text, a link in a new tab; on a group's empty space, the new-card dialog.
   */
  const open = (node: CardNode, event: React.MouseEvent) => {
    if (node.type === 'text' || node.type === 'free') return setEditing(node.id);
    if (node.type === 'link') return webAddress(String(node.data.card.url ?? '')) ? openLink(String(node.data.card.url)) : setEditing(node.id);
    if (node.type === 'group') {
      return setNewCardAt(flow.screenToFlowPosition({ x: event.clientX, y: event.clientY }));
    }
    const itemId = cardItemId(node.data.card);
    if (itemId) return router.push(`/item/${itemId}`);
    const annotationId = cardAnnotationId(node.data.card);
    const a = annotationId ? lib.annotations.find((x) => x.id === annotationId && !x.deletedAt) : undefined;
    if (a) router.push(`/item/${a.itemId}?a=${a.id}`);
  };

  const toolButton = 'flex items-center gap-1 rounded-md px-1.5 py-1 text-sage hover:bg-sand hover:text-ink';

  return (
    <BoardContext.Provider value={api}>
      <div role="toolbar" aria-label={t('toolbar')} className="flex flex-wrap items-center gap-1 border-b border-dust px-4 py-1.5 text-[12.5px]">
        <button type="button" onClick={addInView} title={t('addCardHint')} className={toolButton}>
          <Plus size={14} /> {t('addCard')}
        </button>
        <button type="button" onClick={addGroup} title={t('addGroupHint')} className={toolButton}>
          <GroupIcon size={14} /> {t('addGroup')}
        </button>
        <button type="button" onClick={() => addLink()} title={t('addLinkHint')} className={toolButton}>
          <Link2 size={14} /> {t('addLink')}
        </button>
        <span aria-hidden className="mx-1 h-4 w-px bg-dust" />
        <button type="button" onClick={() => void flow.zoomOut()} title={t('zoomOut')} aria-label={t('zoomOut')} className={toolButton}>
          <ZoomOut size={15} />
        </button>
        <button type="button" onClick={() => void flow.zoomIn()} title={t('zoomIn')} aria-label={t('zoomIn')} className={toolButton}>
          <ZoomIn size={15} />
        </button>
        <button type="button" onClick={() => void flow.fitView({ padding: 0.2, maxZoom: 1, duration: 200 })} title={t('fit')} aria-label={t('fit')} className={toolButton}>
          <FitView size={15} />
        </button>
        <div className="ml-auto">{props.status}</div>
      </div>
      {props.header}
      <div
        ref={wrapper}
        className="qipu-canvas relative min-h-[420px] flex-1"
        onDoubleClick={(e) => {
          if (!(e.target as Element).classList.contains('react-flow__pane')) return;
          setNewCardAt(flow.screenToFlowPosition({ x: e.clientX, y: e.clientY }));
        }}
        onDragOver={(e) => {
          if (!e.dataTransfer.types.includes(CARD_MIME)) return;
          e.preventDefault();
          e.dataTransfer.dropEffect = 'copy';
        }}
        onDrop={(e) => {
          const raw = e.dataTransfer.getData(CARD_MIME);
          if (!raw) return;
          e.preventDefault();
          try {
            place(JSON.parse(raw) as CardSource, flow.screenToFlowPosition({ x: e.clientX, y: e.clientY }));
          } catch {
            // not a card from the Add tab
          }
        }}
        onKeyDown={(e) => {
          // Enter on one chosen card writes in it (a group: its label; a link: its address).
          const target = e.target as Element;
          if (e.key !== 'Enter' || editing || target.closest('input, textarea, button')) return;
          const chosen = nodes.filter((n) => n.selected && (n.type === 'text' || n.type === 'free' || n.type === 'group' || n.type === 'link'));
          if (chosen.length !== 1) return;
          e.preventDefault();
          setEditing(chosen[0].id);
        }}
      >
        <ArrowMarkers />
        <ReactFlow<CardNode, ArrowEdge>
          nodes={nodes}
          edges={edges}
          nodeTypes={nodeTypes}
          edgeTypes={edgeTypes}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onConnect={onConnect}
          onConnectEnd={onConnectEnd}
          onDelete={onDelete}
          onNodeDoubleClick={(event, node) => open(node, event)}
          onNodeDragStart={onNodeDragStart}
          onNodeDrag={onNodeDrag}
          onNodeDragStop={onNodeDragStop}
          elevateNodesOnSelect={false}
          // Shift-click (as in Obsidian), Cmd-click or Ctrl-click adds a card to the chosen ones.
          multiSelectionKeyCode={['Shift', 'Meta', 'Control']}
          onEdgeDoubleClick={(_, edge) => setEditing(edge.id)}
          connectionMode={ConnectionMode.Loose}
          connectionRadius={24}
          deleteKeyCode={['Backspace', 'Delete']}
          zoomOnDoubleClick={false}
          panOnScroll
          minZoom={0.1}
          maxZoom={2}
          // Show everything on opening; on an empty board, the first card does not move the view.
          fitView={start.nodes.length > 0}
          fitViewOptions={{ padding: 0.2, maxZoom: 1 }}
          aria-label={t('board')}
        >
          <Background variant={BackgroundVariant.Dots} gap={22} size={1.4} />
        </ReactFlow>
        {!nodes.length && (
          <p className="pointer-events-none absolute inset-x-0 top-1/3 mx-auto max-w-sm px-6 text-center text-[13.5px] text-sage">{t('empty')}</p>
        )}
      </div>
      {newCardAt && (
        <NewCardDialog
          onClose={() => setNewCardAt(null)}
          onFree={() => {
            setNewCardAt(null);
            addCard(newCardAt.x - FREE_TEXT.width / 2, newCardAt.y - FREE_TEXT.height / 2, '', true);
          }}
          onText={() => {
            setNewCardAt(null);
            addCard(newCardAt.x - TEXT_CARD.width / 2, newCardAt.y - TEXT_CARD.height / 2);
          }}
          picker={<LibraryList canvasId={props.canvasId} placed={props.placed} onAdd={(what) => pickNew(what, newCardAt)} pick />}
        />
      )}
    </BoardContext.Provider>
  );
}

/** The side of a card nearest to a point (where an arrow let go on it joins). */
function nearestSide(node: CardNode, at: { x: number; y: number }): CanvasSide {
  const w = node.width ?? node.measured?.width ?? node.data.card.width;
  const h = node.height ?? node.measured?.height ?? node.data.card.height;
  const distances: [CanvasSide, number][] = [
    ['top', Math.abs(at.y - node.position.y)],
    ['bottom', Math.abs(at.y - (node.position.y + h))],
    ['left', Math.abs(at.x - node.position.x)],
    ['right', Math.abs(at.x - (node.position.x + w))],
  ];
  return distances.sort((a, b) => a[1] - b[1])[0][0];
}
