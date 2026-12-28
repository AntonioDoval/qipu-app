'use client';

// The graph drawn on a <canvas> (spec §11). The layout is d3-force; the drawing, zoom, pan, drag,
// hover and click are ours. Colors come from the CSS variables made from src/lib/tokens.ts, read at
// every draw, so the light and dark themes both work.

import { forceCenter, forceCollide, forceLink, forceManyBody, forceSimulation, forceX, forceY, type Simulation, type SimulationLinkDatum, type SimulationNodeDatum } from 'd3-force';
import { useEffect, useMemo, useRef, useState } from 'react';
import { neighbours, nodeRadius, type GraphEdge, type GraphNode } from '@/lib/graph';

interface Dot extends GraphNode, SimulationNodeDatum {}
type Line = SimulationLinkDatum<Dot> & { type: GraphEdge['type'] };
interface View {
  x: number;
  y: number;
  k: number;
}

const KIND_VAR = { bibliography: '--kind-bibliography', source: '--kind-source', note: '--kind-note', tag: '--accent2', project: '--sage' } as const;

export function GraphCanvas({
  nodes,
  edges,
  selectedId,
  onSelect,
  onOpen,
  onDeselect,
}: {
  nodes: GraphNode[];
  edges: GraphEdge[];
  /** The dot that is selected (its details show in the right panel). */
  selectedId: string | null;
  /** A click on a dot: select it (the graph centers on it). */
  onSelect: (id: string) => void;
  /** A double click on a dot: open it. */
  onOpen: (id: string) => void;
  /** A click on the background (not a drag): nothing stays selected. */
  onDeselect: () => void;
}) {
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const draw = useRef<() => void>(() => {});
  const openRef = useRef(onOpen);
  const selectRef = useRef(onSelect);
  const deselectRef = useRef(onDeselect);
  const selectedRef = useRef<string | null>(selectedId);
  const [hovered, setHovered] = useState<string | null>(null);
  const hoverRef = useRef<string | null>(null);

  useEffect(() => {
    openRef.current = onOpen;
    selectRef.current = onSelect;
    deselectRef.current = onDeselect;
  }, [onOpen, onSelect, onDeselect]);

  useEffect(() => {
    selectedRef.current = selectedId;
    draw.current();
  }, [selectedId]);

  // The layout is rebuilt only when the graph really changes (its dots, labels or lines), not each
  // time the screen around it re-renders (for example when a dot is selected).
  const signature = `${nodes.map((n) => `${n.id}:${n.label}:${n.weight}`).join('|')}#${edges.map((e) => `${e.source}>${e.target}:${e.type}`).join('|')}`;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const data = useMemo(() => ({ nodes, edges }), [signature]);

  useEffect(() => {
    const { nodes, edges } = data;
    const el = canvas.current;
    const box = wrap.current;
    if (!el || !box) return;
    const ctx = el.getContext('2d');
    if (!ctx) return;

    const dots: Dot[] = nodes.map((n, i) => ({ ...n, x: Math.cos(i) * 40 * Math.sqrt(i + 1), y: Math.sin(i) * 40 * Math.sqrt(i + 1) }));
    const byId = new Map(dots.map((d) => [d.id, d]));
    const lines: Line[] = edges.map((e) => ({ source: e.source, target: e.target, type: e.type }));
    const view: View = { x: 0, y: 0, k: 1 };
    let width = 0;
    let height = 0;
    let near = new Set<string>();
    let nearOf: string | null = null;
    // The dot being looked at: the hovered one, else the selected one.
    const focusId = () => hoverRef.current ?? selectedRef.current;
    const nearFor = (id: string | null) => {
      if (nearOf !== id) {
        nearOf = id;
        near = id ? neighbours(edges, id) : new Set();
      }
      return near;
    };

    const sim: Simulation<Dot, Line> = forceSimulation(dots)
      .force('link', forceLink<Dot, Line>(lines).id((d) => d.id).distance(85).strength(0.35))
      .force('charge', forceManyBody().strength(-140).distanceMax(450))
      .force('center', forceCenter(0, 0))
      .force('x', forceX(0).strength(0.025))
      .force('y', forceY(0).strength(0.025))
      .force('collide', forceCollide<Dot>().radius((d) => nodeRadius(d.weight) + 7))
      .on('tick', () => draw.current());

    const css = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim() || '#888';

    draw.current = () => {
      const dpr = window.devicePixelRatio || 1;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);
      ctx.translate(width / 2 + view.x, height / 2 + view.y);
      ctx.scale(view.k, view.k);
      const focus = focusId();
      const nearSet = nearFor(focus);
      const line = css('--stone');
      const accent = css('--accent');
      ctx.lineWidth = 1 / view.k;
      for (const l of lines) {
        const s = l.source as Dot;
        const t = l.target as Dot;
        const lit = !focus || s.id === focus || t.id === focus;
        ctx.globalAlpha = lit ? (focus ? 0.9 : l.type === 'ref' ? 0.75 : 0.45) : 0.06;
        ctx.strokeStyle = line;
        const isRef = l.type === 'ref';
        ctx.strokeStyle = isRef ? accent : line;
        ctx.setLineDash(l.type === 'cite' || l.type === 'tag' || l.type === 'project' || isRef ? [] : [4 / view.k, 3 / view.k]);
        ctx.beginPath();
        ctx.moveTo(s.x ?? 0, s.y ?? 0);
        ctx.lineTo(t.x ?? 0, t.y ?? 0);
        ctx.stroke();
        if (isRef) {
          // An arrowhead at the cited item, just outside its dot.
          const dx = (t.x ?? 0) - (s.x ?? 0);
          const dy = (t.y ?? 0) - (s.y ?? 0);
          const len = Math.hypot(dx, dy) || 1;
          const ux = dx / len;
          const uy = dy / len;
          const tipX = (t.x ?? 0) - ux * (nodeRadius(t.weight) + 1 / view.k);
          const tipY = (t.y ?? 0) - uy * (nodeRadius(t.weight) + 1 / view.k);
          const size = 6 / view.k;
          ctx.setLineDash([]);
          ctx.fillStyle = accent;
          ctx.beginPath();
          ctx.moveTo(tipX, tipY);
          ctx.lineTo(tipX - ux * size - uy * size * 0.5, tipY - uy * size + ux * size * 0.5);
          ctx.lineTo(tipX - ux * size + uy * size * 0.5, tipY - uy * size - ux * size * 0.5);
          ctx.closePath();
          ctx.fill();
        }
      }
      ctx.setLineDash([]);
      for (const d of dots) {
        ctx.globalAlpha = !focus || nearSet.has(d.id) ? 1 : 0.15;
        ctx.fillStyle = css(KIND_VAR[d.kind]);
        ctx.beginPath();
        ctx.arc(d.x ?? 0, d.y ?? 0, nodeRadius(d.weight), 0, Math.PI * 2);
        ctx.fill();
      }
      // The selected dot gets a ring in the accent color.
      const picked = selectedRef.current ? byId.get(selectedRef.current) : undefined;
      if (picked) {
        ctx.globalAlpha = 1;
        ctx.strokeStyle = accent;
        ctx.lineWidth = 2 / view.k;
        ctx.beginPath();
        ctx.arc(picked.x ?? 0, picked.y ?? 0, nodeRadius(picked.weight) + 3 / view.k, 0, Math.PI * 2);
        ctx.stroke();
      }
      // Labels: of the focused dot and its neighbours, the selected one always, and of the big dots
      // once zoomed in. Ink text with a halo in the paper color, so they read on both themes.
      const ink = css('--ink');
      const halo = css('--paper');
      ctx.font = `500 ${13 / view.k}px ${getComputedStyle(document.body).fontFamily}`;
      ctx.textAlign = 'center';
      ctx.lineJoin = 'round';
      ctx.lineWidth = 4 / view.k;
      for (const d of dots) {
        const show = d.id === selectedRef.current || (focus ? nearSet.has(d.id) : view.k > 1.6 && d.weight > 2);
        if (!show) continue;
        ctx.globalAlpha = 1;
        const label = d.label.length > 44 ? `${d.label.slice(0, 42)}…` : d.label;
        const x = d.x ?? 0;
        const y = (d.y ?? 0) + nodeRadius(d.weight) + 14 / view.k;
        ctx.strokeStyle = halo;
        ctx.strokeText(label, x, y);
        ctx.fillStyle = ink;
        ctx.fillText(label, x, y);
      }
      ctx.globalAlpha = 1;
    };

    const resize = () => {
      const r = box.getBoundingClientRect();
      width = r.width;
      height = r.height;
      const dpr = window.devicePixelRatio || 1;
      el.width = Math.round(width * dpr);
      el.height = Math.round(height * dpr);
      draw.current();
    };
    const ro = new ResizeObserver(resize);
    ro.observe(box);
    resize();
    const theme = new MutationObserver(() => draw.current());
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'class'] });

    // The point under the pointer, in the graph's own coordinates.
    const toGraph = (e: { clientX: number; clientY: number }) => {
      const r = el.getBoundingClientRect();
      return { x: (e.clientX - r.left - width / 2 - view.x) / view.k, y: (e.clientY - r.top - height / 2 - view.y) / view.k };
    };
    const dotAt = (e: { clientX: number; clientY: number }): Dot | null => {
      const p = toGraph(e);
      let best: Dot | null = null;
      let bestD = Infinity;
      for (const d of dots) {
        const dist = Math.hypot((d.x ?? 0) - p.x, (d.y ?? 0) - p.y);
        if (dist <= nodeRadius(d.weight) + 3 / view.k && dist < bestD) {
          best = d;
          bestD = dist;
        }
      }
      return best;
    };
    const setHover = (id: string | null) => {
      if (hoverRef.current === id) return;
      hoverRef.current = id;
      setHovered(id);
      draw.current();
    };

    // Slide the view so a dot sits in the middle (it follows the dot while the layout still moves).
    let lastClick: { id: string; at: number } | null = null;
    let slide = 0;
    const centerOn = (dot: Dot) => {
      cancelAnimationFrame(slide);
      const from = { x: view.x, y: view.y, k: view.k };
      const k = Math.max(from.k, 1);
      const start = performance.now();
      const step = (now: number) => {
        const t = Math.min(1, (now - start) / 350);
        const e = 1 - (1 - t) * (1 - t);
        view.k = from.k + (k - from.k) * e;
        view.x = from.x + (-(dot.x ?? 0) * view.k - from.x) * e;
        view.y = from.y + (-(dot.y ?? 0) * view.k - from.y) * e;
        draw.current();
        if (t < 1) slide = requestAnimationFrame(step);
      };
      slide = requestAnimationFrame(step);
    };

    let drag: { dot: Dot | null; sx: number; sy: number; vx: number; vy: number; moved: boolean } | null = null;
    const down = (e: PointerEvent) => {
      el.setPointerCapture(e.pointerId);
      drag = { dot: dotAt(e), sx: e.clientX, sy: e.clientY, vx: view.x, vy: view.y, moved: false };
    };
    const move = (e: PointerEvent) => {
      if (!drag) {
        setHover(dotAt(e)?.id ?? null);
        return;
      }
      if (Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > 4) drag.moved = true;
      if (!drag.moved) return;
      if (drag.dot) {
        const p = toGraph(e);
        drag.dot.fx = p.x;
        drag.dot.fy = p.y;
        sim.alphaTarget(0.25).restart();
      } else {
        view.x = drag.vx + e.clientX - drag.sx;
        view.y = drag.vy + e.clientY - drag.sy;
        draw.current();
      }
    };
    const up = () => {
      if (!drag) return;
      if (drag.dot) {
        if (!drag.moved) {
          const id = drag.dot.id;
          const now = Date.now();
          if (lastClick && lastClick.id === id && now - lastClick.at < 400) {
            lastClick = null;
            openRef.current(id);
          } else {
            lastClick = { id, at: now };
            selectRef.current(id);
            centerOn(drag.dot);
          }
        }
        drag.dot.fx = null;
        drag.dot.fy = null;
        sim.alphaTarget(0);
      } else if (!drag.moved) {
        lastClick = null;
        deselectRef.current();
      }
      drag = null;
    };
    const leave = () => {
      if (!drag) setHover(null);
    };
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const before = toGraph(e);
      view.k = Math.min(6, Math.max(0.2, view.k * Math.exp(-e.deltaY * 0.0015)));
      const r = el.getBoundingClientRect();
      // Keep the point under the pointer where it was.
      view.x = e.clientX - r.left - width / 2 - before.x * view.k;
      view.y = e.clientY - r.top - height / 2 - before.y * view.k;
      draw.current();
    };
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointerleave', leave);
    el.addEventListener('wheel', wheel, { passive: false });

    return () => {
      sim.stop();
      cancelAnimationFrame(slide);
      ro.disconnect();
      theme.disconnect();
      el.removeEventListener('pointerdown', down);
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointerleave', leave);
      el.removeEventListener('wheel', wheel);
      draw.current = () => {};
    };
  }, [data]);

  return (
    <div ref={wrap} className="relative h-full min-h-[320px] w-full">
      <canvas ref={canvas} className="absolute inset-0 h-full w-full touch-none" style={{ cursor: hovered ? 'pointer' : 'grab' }} />
    </div>
  );
}
