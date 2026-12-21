'use client';

// The graph drawn on a <canvas> (spec §11). The layout is d3-force; the drawing, zoom, pan, drag,
// hover and click are ours. Colors come from the CSS variables made from src/lib/tokens.ts, read at
// every draw, so the light and dark themes both work.

import { forceCenter, forceCollide, forceLink, forceManyBody, forceSimulation, forceX, forceY, type Simulation, type SimulationLinkDatum, type SimulationNodeDatum } from 'd3-force';
import { useEffect, useRef, useState } from 'react';
import { neighbours, nodeRadius, type GraphEdge, type GraphNode } from '@/lib/graph';

interface Dot extends GraphNode, SimulationNodeDatum {}
type Line = SimulationLinkDatum<Dot> & { type: GraphEdge['type'] };
interface View {
  x: number;
  y: number;
  k: number;
}

const KIND_VAR = { bibliography: '--kind-bibliography', source: '--kind-source', note: '--kind-note', tag: '--accent2', project: '--sage' } as const;

export function GraphCanvas({ nodes, edges, onOpen }: { nodes: GraphNode[]; edges: GraphEdge[]; onOpen: (id: string) => void }) {
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const draw = useRef<() => void>(() => {});
  const openRef = useRef(onOpen);
  const [hovered, setHovered] = useState<string | null>(null);
  const hoverRef = useRef<string | null>(null);

  useEffect(() => {
    openRef.current = onOpen;
  }, [onOpen]);

  useEffect(() => {
    const el = canvas.current;
    const box = wrap.current;
    if (!el || !box) return;
    const ctx = el.getContext('2d');
    if (!ctx) return;

    const dots: Dot[] = nodes.map((n, i) => ({ ...n, x: Math.cos(i) * 40 * Math.sqrt(i + 1), y: Math.sin(i) * 40 * Math.sqrt(i + 1) }));
    const lines: Line[] = edges.map((e) => ({ source: e.source, target: e.target, type: e.type }));
    const view: View = { x: 0, y: 0, k: 1 };
    let width = 0;
    let height = 0;
    let near = new Set<string>();

    const sim: Simulation<Dot, Line> = forceSimulation(dots)
      .force('link', forceLink<Dot, Line>(lines).id((d) => d.id).distance(45).strength(0.5))
      .force('charge', forceManyBody().strength(-45).distanceMax(260))
      .force('center', forceCenter(0, 0))
      .force('x', forceX(0).strength(0.05))
      .force('y', forceY(0).strength(0.05))
      .force('collide', forceCollide<Dot>().radius((d) => nodeRadius(d.weight) + 2))
      .on('tick', () => draw.current());

    const css = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim() || '#888';

    draw.current = () => {
      const dpr = window.devicePixelRatio || 1;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);
      ctx.translate(width / 2 + view.x, height / 2 + view.y);
      ctx.scale(view.k, view.k);
      const focus = hoverRef.current;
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
        ctx.globalAlpha = !focus || near.has(d.id) ? 1 : 0.15;
        ctx.fillStyle = css(KIND_VAR[d.kind]);
        ctx.beginPath();
        ctx.arc(d.x ?? 0, d.y ?? 0, nodeRadius(d.weight), 0, Math.PI * 2);
        ctx.fill();
      }
      // Titles: of the hovered dot and its neighbours, and of the big dots once zoomed in.
      ctx.fillStyle = css('--ink');
      ctx.font = `${12 / view.k}px sans-serif`;
      ctx.textAlign = 'center';
      for (const d of dots) {
        const show = focus ? near.has(d.id) : view.k > 1.6 && d.weight > 2;
        if (!show) continue;
        ctx.globalAlpha = 1;
        const label = d.title.length > 40 ? `${d.title.slice(0, 38)}…` : d.title;
        ctx.fillText(label, d.x ?? 0, (d.y ?? 0) + nodeRadius(d.weight) + 12 / view.k);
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
      near = id ? neighbours(edges, id) : new Set();
      setHovered(id);
      draw.current();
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
        if (!drag.moved) openRef.current(drag.dot.id);
        drag.dot.fx = null;
        drag.dot.fy = null;
        sim.alphaTarget(0);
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
      ro.disconnect();
      theme.disconnect();
      el.removeEventListener('pointerdown', down);
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointerleave', leave);
      el.removeEventListener('wheel', wheel);
      draw.current = () => {};
    };
  }, [nodes, edges]);

  return (
    <div ref={wrap} className="relative h-full min-h-[320px] w-full">
      <canvas ref={canvas} className="absolute inset-0 h-full w-full touch-none" style={{ cursor: hovered ? 'pointer' : 'grab' }} />
    </div>
  );
}
