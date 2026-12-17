'use client';

// The board of a canvas (spec §7D, step 1): text cards (Markdown) joined by arrows with an optional
// label. Double-click the board for a card; drag from the dot on a card's edge to another card for
// an arrow (or to empty space, for a new card at its end). Deleting shows Undo. Drawn with React
// Flow; what it shows is turned back into JSON Canvas (flow.ts) whenever it changes.

import '@xyflow/react/dist/base.css';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import {
  Background,
  BackgroundVariant,
  BaseEdge,
  ConnectionMode,
  EdgeLabelRenderer,
  getBezierPath,
  NodeResizer,
  NodeToolbar,
  Position,
  ReactFlow,
  useReactFlow,
  type Connection,
  type EdgeProps,
  type NodeProps,
  type OnConnectEnd,
  type OnEdgesChange,
  type OnNodesChange,
  type OnDelete,
} from '@xyflow/react';
import { FitView, Pencil, Plus, X, ZoomIn, ZoomOut } from '@/components/ui/icons';
import { MarkdownPage } from '@/components/textReader/MarkdownPage';
import { useToast } from '@/components/ui/Toaster';
import { useLibrary } from '@/components/library/LibraryProvider';
import { CANVAS_SIDES, cardAnnotationId, cardItemId, newCanvasId, TEXT_CARD, type CanvasData, type CanvasEdge, type CanvasNode, type CanvasSide } from '@/lib/canvas';
import { BoardContext, useBoard, type BoardApi } from './boardContext';
import { CARD_MIME, HighlightCard, ItemCard, Sides, ToolButton, useCardMaker, type CardSource } from './cards';
import { fromFlow, oppositeSide, toArrowEdge, toCardNode, toFlow, type ArrowEdge, type CardNode } from './flow';

const MARKER = 'qipu-canvas-arrowhead';
const asSide = (v: string | null | undefined): CanvasSide | undefined => (CANVAS_SIDES.includes(v as CanvasSide) ? (v as CanvasSide) : undefined);

const nodeTypes = { text: TextCard, other: OtherCard, item: ItemCard, highlight: HighlightCard };
const edgeTypes = { arrow: Arrow };

export function Board(props: {
  initial: CanvasData;
  onChange: (data: CanvasData) => void;
  header: React.ReactNode;
  status: React.ReactNode;
  /** Filled with the board's way to place an item or highlight in the middle of the view (the Add tab's +). */
  adderRef?: React.RefObject<((what: CardSource) => void) | null>;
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

  /** A new text card at this place (its top-left corner), selected and ready to write in. */
  const addCard = (x: number, y: number): string => {
    const card: CanvasNode = { id: newCanvasId(takenIds()), type: 'text', x: Math.round(x), y: Math.round(y), ...TEXT_CARD, text: '' };
    setNodes((ns) => [...ns.map((n) => (n.selected ? { ...n, selected: false } : n)), { ...toCardNode(card), selected: true }]);
    setEdges((es) => es.map((e) => (e.selected ? { ...e, selected: false } : e)));
    setEditing(card.id);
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
        const card = current.current.nodes.find((n) => n.id === id);
        const joined = current.current.edges.some((e) => e.source === id || e.target === id);
        if (card?.type === 'text' && !(card.data.card.text ?? '').trim() && !joined) setNodes((ns) => ns.filter((n) => n.id !== id));
      },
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

  /** An item or highlight card, centred on this place (or in the middle of the view), chosen. */
  const place = (what: CardSource, center?: { x: number; y: number }) => {
    const card = makeCard(newCanvasId(takenIds()), what, { x: 0, y: 0 });
    if (!card) return;
    const at = center ? { x: center.x - card.width / 2, y: center.y - card.height / 2 } : inView(card);
    const placed = { ...card, x: Math.round(at.x), y: Math.round(at.y) };
    setNodes((ns) => [...ns.map((n) => (n.selected ? { ...n, selected: false } : n)), { ...toCardNode(placed), selected: true }]);
    setEdges((es) => es.map((e) => (e.selected ? { ...e, selected: false } : e)));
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

  /** Double-click: write in a text card; open an item card's item, or a highlight in its text. */
  const open = (node: CardNode) => {
    if (node.type === 'text') return setEditing(node.id);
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
          const at = flow.screenToFlowPosition({ x: e.clientX, y: e.clientY });
          addCard(at.x - TEXT_CARD.width / 2, at.y - TEXT_CARD.height / 2);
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
          // Enter on one chosen card writes in it.
          const target = e.target as Element;
          if (e.key !== 'Enter' || editing || target.closest('input, textarea, button')) return;
          const chosen = nodes.filter((n) => n.selected && n.type === 'text');
          if (chosen.length !== 1) return;
          e.preventDefault();
          setEditing(chosen[0].id);
        }}
      >
        <svg aria-hidden className="absolute h-0 w-0">
          <defs>
            <marker id={MARKER} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
              <path d="M0,0 L10,5 L0,10 z" style={{ fill: 'var(--stone)' }} />
            </marker>
          </defs>
        </svg>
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
          onNodeDoubleClick={(_, node) => open(node)}
          onEdgeDoubleClick={(_, edge) => setEditing(edge.id)}
          connectionMode={ConnectionMode.Loose}
          connectionRadius={24}
          deleteKeyCode={['Backspace', 'Delete']}
          zoomOnDoubleClick={false}
          panOnScroll
          minZoom={0.1}
          maxZoom={2}
          fitView
          fitViewOptions={{ padding: 0.2, maxZoom: 1 }}
          aria-label={t('board')}
        >
          <Background variant={BackgroundVariant.Dots} gap={22} size={1.4} />
        </ReactFlow>
        {!nodes.length && (
          <p className="pointer-events-none absolute inset-x-0 top-1/3 mx-auto max-w-sm px-6 text-center text-[13.5px] text-sage">{t('empty')}</p>
        )}
      </div>
    </BoardContext.Provider>
  );
}

/** The side of a card nearest to a point (where an arrow let go on it joins). */
function nearestSide(node: CardNode, at: { x: number; y: number }): CanvasSide {
  const w = node.width ?? node.data.card.width;
  const h = node.height ?? node.data.card.height;
  const distances: [CanvasSide, number][] = [
    ['top', Math.abs(at.y - node.position.y)],
    ['bottom', Math.abs(at.y - (node.position.y + h))],
    ['left', Math.abs(at.x - node.position.x)],
    ['right', Math.abs(at.x - (node.position.x + w))],
  ];
  return distances.sort((a, b) => a[1] - b[1])[0][0];
}

const toolbarClass = 'flex gap-0.5 rounded-md border border-dust bg-surface p-0.5 shadow-sm';

function TextCard({ id, data, selected }: NodeProps<CardNode>) {
  const t = useTranslations('canvas');
  const board = useBoard();
  const editing = board.editing === id;
  const text = data.card.text ?? '';
  return (
    <>
      <NodeResizer isVisible={!!selected} minWidth={80} minHeight={40} lineClassName="qipu-canvas-resize-line" handleClassName="qipu-canvas-resize-handle" />
      <NodeToolbar isVisible={!!selected && !editing} position={Position.Top} className={toolbarClass}>
        <ToolButton label={t('edit')} onClick={() => board.startEditing(id)}>
          <Pencil size={14} />
        </ToolButton>
        <ToolButton label={t('deleteCard')} onClick={() => board.remove({ nodes: [id] })}>
          <X size={14} />
        </ToolButton>
      </NodeToolbar>
      <Sides />
      <div
        className={`flex h-full w-full overflow-hidden rounded-lg border bg-surface text-[13.5px] leading-snug text-ink shadow-sm ${selected ? 'border-accent' : 'border-dust'}`}
      >
        {editing ? (
          <CardEditor text={text} placeholder={t('cardPlaceholder')} onText={(v) => board.setCardText(id, v)} onDone={() => board.stopEditing(id)} />
        ) : text.trim() ? (
          <div className="qipu-canvas-card min-w-0 flex-1 overflow-hidden px-3 py-2">
            <MarkdownPage text={text} />
          </div>
        ) : (
          <p className="px-3 py-2 text-stone">{t('emptyCard')}</p>
        )}
      </div>
    </>
  );
}

function CardEditor(props: { text: string; placeholder: string; onText: (text: string) => void; onDone: () => void }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.focus();
    el.setSelectionRange(el.value.length, el.value.length);
  }, []);
  return (
    <textarea
      ref={ref}
      value={props.text}
      placeholder={props.placeholder}
      onChange={(e) => props.onText(e.target.value)}
      onBlur={props.onDone}
      onKeyDown={(e) => e.key === 'Escape' && e.currentTarget.blur()}
      className="nodrag nowheel nopan h-full w-full resize-none bg-transparent px-3 py-2 font-mono text-[12.5px] leading-relaxed outline-none placeholder:text-stone"
    />
  );
}

/** A card of a kind Qipu does not draw yet (a group, file or link from Obsidian): kept, moved, joined. */
function OtherCard({ data, selected }: NodeProps<CardNode>) {
  const t = useTranslations('canvas');
  const card = data.card;
  const name = [card.label, card.file, card.url].find((v): v is string => typeof v === 'string' && !!v) ?? card.type;
  return (
    <>
      <Sides />
      <div
        title={t('later')}
        className={`h-full w-full rounded-lg border border-dashed px-3 py-2 text-[12.5px] text-sage ${selected ? 'border-accent' : 'border-stone'}`}
      >
        <span className="break-words">{name}</span>
      </div>
    </>
  );
}

function Arrow({ id, sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, data, selected }: EdgeProps<ArrowEdge>) {
  const t = useTranslations('canvas');
  const board = useBoard();
  const [path, labelX, labelY] = getBezierPath({ sourceX, sourceY, sourcePosition, targetX, targetY, targetPosition });
  const arrow = data?.arrow;
  const label = arrow?.label ?? '';
  const editing = board.editing === id;
  return (
    <>
      <BaseEdge
        id={id}
        path={path}
        interactionWidth={18}
        markerEnd={arrow?.toEnd === 'none' ? undefined : `url(#${MARKER})`}
        markerStart={arrow?.fromEnd === 'arrow' ? `url(#${MARKER})` : undefined}
        style={{ stroke: selected ? 'var(--accent)' : 'var(--stone)', strokeWidth: selected ? 2 : 1.5 }}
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
