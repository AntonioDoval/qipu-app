'use client';

// The PDF itself, shown with pdf.js's own viewer (only visible pages are drawn, so long books
// stay fast; the text layer makes text selectable). Qipu adds one layer per page for highlights,
// placed under the text so selection keeps working. Positions are PDF points (see geometry.ts).

import { PDF_ASSETS, PDF_WORKER } from '@/lib/pdf/assets';
import 'pdfjs-dist/web/pdf_viewer.css';
import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import type { Annotation, TextQuote } from '@/data';
import { boxFrom, cleanSelectedText, commentAt, COMMENT_BOX, contains, drawingTop, fragmentsOf, hitsDrawing, mergeLines, simplifyPath, starPoints, type Point, type Rect } from './geometry';
import { annotationColor } from '@/lib/pdfColors';
import type { PageItem } from '@/lib/pdf/reflow';

/** A text selection ready to become a highlight (one per page it covers). */
export interface PendingHighlight {
  page: number;
  pageLabel: string | null;
  rects: Rect[];
  text: string;
  quote: TextQuote;
}

/** One search result: the k-th match on a page, with a little text around it. */
export interface SearchHit {
  page: number;
  /** Which match on that page (0 = first). */
  k: number;
  before: string;
  match: string;
  after: string;
}

/** Lower case, no accents, one character in → one character out (so positions stay the same). */
const foldChar = (c: string) => c.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().charAt(0) || c;
const fold = (s: string) => Array.from(s, foldChar).join('');

const SVG = 'http://www.w3.org/2000/svg';
function svgEl(name: string, attrs: Record<string, string>): SVGElement {
  const el = document.createElementNS(SVG, name);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  return el;
}

/** The page's drawing area (same as its canvas and text layer). */
function originOf(pv: { div: HTMLElement }): HTMLElement {
  return (pv.div.querySelector('.canvasWrapper') as HTMLElement | null) ?? (pv.div.querySelector('.textLayer') as HTMLElement | null) ?? pv.div;
}

/** Screen point → PDF points on that page. */
function toPdf(pv: { div: HTMLElement; viewport: { convertToPdfPoint: (x: number, y: number) => number[] } }, clientX: number, clientY: number): Point {
  const b = originOf(pv).getBoundingClientRect();
  const [x, y] = pv.viewport.convertToPdfPoint(clientX - b.left, clientY - b.top);
  return [x, y];
}

/** PDF points → percent of the page (the SVG layers use a 0–100 box). */
function pctOf(pv: { viewport: { width: number; height: number; convertToViewportPoint: (x: number, y: number) => number[] } }) {
  const vp = pv.viewport;
  return (p: Point): Point => {
    const [x, y] = vp.convertToViewportPoint(p[0], p[1]);
    return [(x / vp.width) * 100, (y / vp.height) * 100];
  };
}

/** SVG elements for a shape or pen stroke. */
function shapeElements(kind: DrawingKind, position: { box?: Rect; paths?: Point[][] }, pct: (p: Point) => Point, attrs: Record<string, string>): SVGElement[] {
  const list = (pts: Point[]) => pts.map((p) => pct(p).map((v) => v.toFixed(3)).join(',')).join(' ');
  if (kind === 'ink') return (position.paths ?? []).map((path) => svgEl('polyline', { ...attrs, points: list(path.length === 1 ? [path[0], path[0]] : path) }));
  const box = position.box;
  if (!box) return [];
  const [ax, ay] = pct([box[0], box[1]]);
  const [bx, by] = pct([box[2], box[3]]);
  const x = Math.min(ax, bx);
  const y = Math.min(ay, by);
  const w = Math.abs(bx - ax);
  const h = Math.abs(by - ay);
  if (kind === 'square') return [svgEl('rect', { ...attrs, x: String(x), y: String(y), width: String(w), height: String(h) })];
  if (kind === 'circle') return [svgEl('ellipse', { ...attrs, cx: String(x + w / 2), cy: String(y + h / 2), rx: String(w / 2), ry: String(h / 2) })];
  return [svgEl('polygon', { ...attrs, points: list(starPoints(box)) })];
}

/** The text of a range in the text layer, with line ends (<br>) as line breaks, not glued words. */
function rangeText(range: Range): string {
  const frag = range.cloneContents();
  frag.querySelectorAll('br').forEach((br) => br.replaceWith('\n'));
  return frag.textContent ?? '';
}

/** Every occurrence of `query` in a page's text layer, as DOM ranges, in reading order. */
function matchRanges(layer: HTMLElement, query: string): Range[] {
  const q = fold(query.trim());
  if (!q) return [];
  const nodes: { node: Text; start: number }[] = [];
  let all = '';
  const walker = document.createTreeWalker(layer, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode() as Text | null; node; node = walker.nextNode() as Text | null) {
    if (node.parentElement?.closest('.endOfContent')) continue;
    nodes.push({ node, start: all.length });
    all += node.data;
  }
  if (!nodes.length) return [];
  const locate = (pos: number) => {
    let n = nodes[0];
    for (const x of nodes) {
      if (x.start <= pos) n = x;
      else break;
    }
    return { node: n.node, offset: Math.min(pos - n.start, n.node.data.length) };
  };
  const hay = fold(all);
  const out: Range[] = [];
  for (let i = hay.indexOf(q); i >= 0; i = hay.indexOf(q, i + q.length)) {
    const a = locate(i);
    const b = locate(i + q.length);
    const r = document.createRange();
    r.setStart(a.node, a.offset);
    r.setEnd(b.node, b.offset);
    out.push(r);
  }
  return out;
}

export interface PdfHandle {
  scrollToAnnotation: (a: Annotation) => void;
  scrollToPage: (page: number) => void;
  zoomBy: (factor: number) => void;
  fitWidth: () => void;
  find: (query: string, options?: { again?: boolean; previous?: boolean }) => void;
  /** Select the current search hit, so 1–5 can highlight it. */
  selectFound: () => void;
  /** Every match in the whole text, page by page. */
  searchAll: (query: string, onProgress?: (done: number, total: number) => void) => Promise<SearchHit[]>;
  /** Go to one match and select it (so 1–5 highlights it). */
  selectHit: (hit: SearchHit, query: string) => Promise<void>;
  /** The PDF's own label of a page ("xii"), if it has one. */
  pdfLabel: (page: number) => string | null;
  /** The text inside a box on a page (for a note made from a shape), in reading order. */
  textIn: (page: number, box: Rect) => Promise<string>;
  /** A page's pieces of text as the PDF has them, with their font (the phone's Text view joins them into paragraphs). */
  pageItems: (page: number) => Promise<PageItem[]>;
}

/** Drawing tools; 'select' is reading and highlighting text. 'text' and 'comment' place a comment. */
export type Tool = 'select' | 'square' | 'circle' | 'star' | 'pen' | 'text' | 'comment' | 'eraser';
export type DrawingKind = 'square' | 'circle' | 'star' | 'ink';
export interface NewDrawing {
  kind: DrawingKind;
  page: number;
  position: { box: Rect } | { paths: Point[][] };
}

export interface PageInfo {
  page: number;
  pages: number;
  label: string | null;
  scale: number;
  /** The PDF's own page labels ("i", "ii", "1"…), when it has them. */
  labels?: (string | null)[] | null;
}

interface Props {
  data: Uint8Array;
  /**
   * An image shown in the reader (spec §11): the picture (an address the browser can show), drawn
   * by the browser over page 1, which is an empty page of the image's size.
   */
  picture?: string | null;
  annotations: Annotation[];
  /** Hex colors of slots 1–5. */
  colors: string[];
  selectedId: string | null;
  /** Search marks: every match of `query`, and the current one darker. */
  search: { query: string; current: { page: number; k: number } | null } | null;
  onReady: (info: PageInfo) => void;
  onPage: (info: PageInfo) => void;
  onSelection: (pending: PendingHighlight[] | null, anchor: DOMRect | null) => void;
  onAnnotationClick: (id: string, anchor: DOMRect) => void;
  onFindCount: (count: { current: number; total: number } | null) => void;
  /** The active tool and color (hex) for shapes and pen. */
  tool: Tool;
  drawColor: string;
  onDraw: (d: NewDrawing) => void;
  onErase: (id: string) => void;
  /** A click with the Text or Comment tool: a new comment goes there. */
  onPlaceComment: (c: { page: number; at: Point; show: 'text' | 'icon' }) => void;
  /** A comment dragged to a new place on its page. */
  onMoveComment: (id: string, at: Point) => void;
  /** Placeholder shown in an empty text comment. */
  emptyComment: string;
  onError: (message: string) => void;
}

/* eslint-disable @typescript-eslint/no-explicit-any -- pdf.js's viewer classes are loosely typed */
type Viewer = any;
type PageView = any;

const LAYER = 'qipu-hl-layer';
const onPhone = () => window.matchMedia('(max-width: 767px)').matches;

export const PdfView = forwardRef<PdfHandle, Props>(function PdfView(props, ref) {
  const container = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const viewer = useRef<Viewer>(null);
  const eventBus = useRef<any>(null);
  const lastQuery = useRef('');
  /** The highlight under the mouse: all its pieces light up together. */
  const hoverId = useRef<string | null>(null);
  const doc = useRef<any>(null);
  /** Page text as the text layer shows it (pieces joined), and with line ends as spaces. */
  const texts = useRef(new Map<number, { plain: string; spaced: string; map: number[] }>());
  // Latest props for pdf.js callbacks (they are registered once).
  const latest = useRef(props);
  useEffect(() => {
    latest.current = props;
  });

  // ── Highlights layer ──
  const drawPage = (pageNumber: number) => {
    drawPicture(pageNumber);
    drawDrawings(pageNumber);
    drawHighlights(pageNumber);
    drawComments(pageNumber);
  };

  // ── An image's picture: over its empty page, under every other layer ──
  const drawPicture = (pageNumber: number) => {
    const src = latest.current.picture;
    const pv: PageView = viewer.current?.getPageView(pageNumber - 1);
    if (!pv?.div || pageNumber !== 1) return;
    let img = pv.div.querySelector('img.qipu-picture') as HTMLImageElement | null;
    if (!src) {
      img?.remove();
      return;
    }
    if (!img) {
      img = document.createElement('img');
      img.className = 'qipu-picture';
      img.alt = '';
      img.draggable = false;
    }
    if (img.getAttribute('src') !== src) img.src = src;
    // Right after the page's drawing (its canvas), before the marks and the text layer.
    const canvas = pv.div.querySelector('.canvasWrapper');
    if (canvas && img.previousElementSibling !== canvas) canvas.after(img);
    else if (!canvas && img.parentElement !== pv.div) pv.div.prepend(img);
  };

  // ── Comments: visible text, or an icon, above everything (they can be clicked and dragged) ──
  const drawComments = (pageNumber: number) => {
    const pv: PageView = viewer.current?.getPageView(pageNumber - 1);
    if (!pv?.div || !pv.viewport) return;
    const { annotations, colors, selectedId, emptyComment } = latest.current;
    const mine = annotations.filter((a) => a.page === pageNumber && commentAt(a));
    let layer = pv.div.querySelector('.qipu-comment-layer') as HTMLDivElement | null;
    if (!mine.length) {
      layer?.remove();
      return;
    }
    if (!layer) {
      layer = document.createElement('div');
      layer.className = 'qipu-comment-layer';
      pv.div.appendChild(layer);
    }
    const vp = pv.viewport;
    const pct = pctOf(pv);
    // Screen pixels per PDF point at this zoom.
    const [ax, ay] = vp.convertToViewportPoint(0, 0) as number[];
    const [bx, by] = vp.convertToViewportPoint(100, 0) as number[];
    const px = Math.hypot(bx - ax, by - ay) / 100;
    layer.replaceChildren(
      ...mine.map((a) => {
        const c = commentAt(a)!;
        const [left, top] = pct(c.at);
        const el = document.createElement('div');
        el.dataset.id = a.id;
        el.className = ['qipu-comment', c.show === 'text' ? 'qipu-comment-text' : 'qipu-comment-icon', a.id === selectedId && 'qipu-comment-selected']
          .filter(Boolean)
          .join(' ');
        el.style.left = `${left}%`;
        el.style.top = `${top}%`;
        el.style.setProperty('--c', annotationColor(a, colors));
        if (c.show === 'text') {
          el.textContent = a.text?.trim() ? a.text : emptyComment;
          if (!a.text?.trim()) el.classList.add('qipu-comment-empty');
          el.style.fontSize = `${COMMENT_BOX.fontPt * px}px`;
          el.style.padding = `${(COMMENT_BOX.padPt * px) / 2}px ${COMMENT_BOX.padPt * px}px`;
          el.style.maxWidth = `${COMMENT_BOX.maxWidthPt * px}px`;
        } else {
          el.title = a.text ?? '';
          el.innerHTML =
            '<svg viewBox="0 0 24 24" width="100%" height="100%" aria-hidden="true"><path d="M4 4h16a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H9l-4 3.5V17H4a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1z"/></svg>';
        }
        return el;
      }),
    );
  };

  // ── Shapes and pen strokes: an SVG above the text (lines only, nothing to read through) ──
  const drawDrawings = (pageNumber: number) => {
    const pv: PageView = viewer.current?.getPageView(pageNumber - 1);
    if (!pv?.div || !pv.viewport) return;
    const { annotations, colors, selectedId } = latest.current;
    const mine = annotations.filter((a) => a.kind !== 'highlight' && a.kind !== 'comment' && a.page === pageNumber && a.position);
    let svg = pv.div.querySelector('.qipu-draw-layer') as SVGSVGElement | null;
    if (!mine.length) {
      svg?.remove();
      return;
    }
    if (!svg) {
      svg = svgEl('svg', { class: 'qipu-draw-layer', viewBox: '0 0 100 100', preserveAspectRatio: 'none' }) as SVGSVGElement;
      pv.div.appendChild(svg);
    }
    const pct = pctOf(pv);
    const hover = hoverId.current;
    svg.replaceChildren(
      ...mine.flatMap((a) => {
        const attrs = {
          'data-id': a.id,
          class: ['qipu-shape', a.id === selectedId && 'qipu-shape-selected', a.id === hover && 'qipu-shape-hover'].filter(Boolean).join(' '),
          stroke: annotationColor(a, colors),
        };
        return shapeElements(a.kind as DrawingKind, a.position as { box?: Rect; paths?: Point[][] }, pct, attrs);
      }),
    );
  };

  const drawHighlights = (pageNumber: number) => {
    const v = viewer.current;
    const pv: PageView = v?.getPageView(pageNumber - 1);
    if (!pv?.div || !pv.viewport) return;
    const { annotations, colors, selectedId } = latest.current;
    // Every piece on this page, of every highlight (a highlight may continue on other pages).
    const pieces = annotations.flatMap((a) => {
      const all = fragmentsOf(a);
      return all.map((f, i) => ({ a, f, n: i + 1, linked: all.length > 1 })).filter((x) => x.f.page === pageNumber);
    });
    let layer = pv.div.querySelector(`.${LAYER}`) as HTMLDivElement | null;
    if (!pieces.length) {
      layer?.remove();
      return;
    }
    if (!layer) {
      layer = document.createElement('div');
      layer.className = LAYER;
      // Under the text layer: the text stays selectable, the color shows through.
      const text = pv.div.querySelector('.textLayer');
      pv.div.insertBefore(layer, text ?? null);
    }
    const vp = pv.viewport;
    const pct = (r: Rect) => {
      // Two corners, PDF points → screen pixels at the current zoom → percent of the page.
      const [x1, y1] = vp.convertToViewportPoint(r[0], r[1]) as number[];
      const [x2, y2] = vp.convertToViewportPoint(r[2], r[3]) as number[];
      return {
        left: (Math.min(x1, x2) / vp.width) * 100,
        top: (Math.min(y1, y2) / vp.height) * 100,
        width: (Math.abs(x2 - x1) / vp.width) * 100,
        height: (Math.abs(y2 - y1) / vp.height) * 100,
      };
    };
    const hover = hoverId.current;
    layer.replaceChildren(
      ...pieces.flatMap(({ a, f, n, linked }) => {
        const color = annotationColor(a, colors);
        const els = (f.rects as Rect[]).map((r) => {
          const box = pct(r);
          const el = document.createElement('div');
          el.className = ['qipu-hl', linked && 'qipu-hl-linked', a.id === selectedId && 'qipu-hl-selected', a.id === hover && 'qipu-hl-hover']
            .filter(Boolean)
            .join(' ');
          el.dataset.id = a.id;
          el.style.left = `${box.left}%`;
          el.style.top = `${box.top}%`;
          el.style.width = `${box.width}%`;
          el.style.height = `${box.height}%`;
          el.style.background = color;
          return el;
        });
        // Pieces of one highlight: a small number in the margin (1, 2, 3…) shows they belong together.
        if (linked && f.rects.length) {
          const first = pct(f.rects[0] as Rect);
          const badge = document.createElement('div');
          badge.className = 'qipu-hl-badge';
          badge.dataset.id = a.id;
          badge.textContent = String(n);
          badge.style.left = `calc(${first.left}% - 15px)`;
          badge.style.top = `${first.top}%`;
          badge.style.background = color;
          els.push(badge);
        }
        return els;
      }),
    );
  };

  // ── Search marks, drawn from the text's own position (exact at any zoom) ──
  const drawSearch = (pageNumber: number) => {
    const pv: PageView = viewer.current?.getPageView(pageNumber - 1);
    if (!pv?.div) return;
    const s = latest.current.search;
    const text = pv.div.querySelector('.textLayer') as HTMLElement | null;
    let layer = pv.div.querySelector('.qipu-search-layer') as HTMLDivElement | null;
    const ranges = s && s.query.trim().length >= 2 && text ? matchRanges(text, s.query) : [];
    if (!ranges.length || !text) {
      layer?.remove();
      return;
    }
    if (!layer) {
      layer = document.createElement('div');
      layer.className = 'qipu-search-layer';
      pv.div.insertBefore(layer, text);
    }
    const box = text.getBoundingClientRect();
    layer.replaceChildren(
      ...ranges.flatMap((r, k) =>
        [...r.getClientRects()]
          .filter((c) => c.width > 0.5 && c.height > 0.5)
          .map((c) => {
            const el = document.createElement('div');
            const current = s?.current?.page === pageNumber && s.current.k === k;
            el.className = current ? 'qipu-search qipu-search-current' : 'qipu-search';
            el.style.left = `${((c.left - box.left) / box.width) * 100}%`;
            el.style.top = `${((c.top - box.top) / box.height) * 100}%`;
            el.style.width = `${(c.width / box.width) * 100}%`;
            el.style.height = `${(c.height / box.height) * 100}%`;
            return el;
          }),
      ),
    );
  };

  useEffect(() => {
    const v = viewer.current;
    if (!v) return;
    for (let n = 1; n <= v.pagesCount; n++) drawSearch(n);
  }, [props.search?.query, props.search?.current?.page, props.search?.current?.k]);

  const drawAll = () => {
    const v = viewer.current;
    if (!v) return;
    for (let n = 1; n <= v.pagesCount; n++) drawPage(n);
  };

  // Redraw when annotations, colors or the selected one change (the drawing reads them through `latest`).
  useEffect(drawAll, [props.annotations, props.colors, props.selectedId, props.picture]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Load the document once per file ──
  useEffect(() => {
    let cancelled = false;
    let task: any = null;
    const info = (): PageInfo => {
      const v = viewer.current;
      return { page: v.currentPageNumber, pages: v.pagesCount, label: v.currentPageLabel ?? null, scale: v.currentScale };
    };
    (async () => {
      try {
        const pdfjs = await import('pdfjs-dist');
        pdfjs.GlobalWorkerOptions.workerSrc = PDF_WORKER;
        (globalThis as any).pdfjsLib = pdfjs; // the viewer module looks for it
        const ui = await import('pdfjs-dist/web/pdf_viewer.mjs');
        if (cancelled || !container.current || !inner.current) return;
        const bus = new ui.EventBus();
        const linkService = new ui.PDFLinkService({ eventBus: bus });
        const findController = new ui.PDFFindController({ eventBus: bus, linkService });
        const v = new ui.PDFViewer({
          container: container.current,
          viewer: inner.current,
          eventBus: bus,
          linkService,
          findController,
          textLayerMode: 1,
          annotationMode: pdfjs.AnnotationMode.DISABLE,
          // On a phone the page takes the whole width.
          removePageBorders: onPhone(),
        });
        linkService.setViewer(v);
        viewer.current = v;
        eventBus.current = bus;
        bus.on('pagesinit', () => {
          v.currentScaleValue = 'page-width';
          const ready = info();
          void doc.current
            ?.getPageLabels()
            .then((labels: (string | null)[] | null) => latest.current.onReady({ ...ready, labels }))
            .catch(() => latest.current.onReady(ready));
        });
        bus.on('pagechanging', () => latest.current.onPage(info()));
        bus.on('scalechanging', () => latest.current.onPage(info()));
        bus.on('pagerendered', (e: { pageNumber: number }) => drawPage(e.pageNumber));
        bus.on('textlayerrendered', (e: { pageNumber: number }) => {
          drawPage(e.pageNumber);
          drawSearch(e.pageNumber);
        });
        bus.on('updatefindmatchescount', (e: { matchesCount: { current: number; total: number } }) =>
          latest.current.onFindCount(e.matchesCount),
        );
        bus.on('updatefindcontrolstate', (e: { matchesCount: { current: number; total: number } }) =>
          latest.current.onFindCount(e.matchesCount),
        );
        // pdf.js may take ownership of the bytes: give it a copy.
        task = pdfjs.getDocument({ data: props.data.slice(), ...PDF_ASSETS });
        const pdfDoc = await task.promise;
        if (cancelled) return;
        doc.current = pdfDoc;
        texts.current.clear();
        v.setDocument(pdfDoc);
        linkService.setDocument(pdfDoc);
      } catch (e) {
        if (!cancelled) latest.current.onError(e instanceof Error ? e.message : String(e));
      }
    })();
    return () => {
      cancelled = true;
      viewer.current?.setDocument(null);
      viewer.current = null;
      void task?.destroy();
    };
    // Only when the file changes: pdf.js callbacks read the latest props through `latest`.
  }, [props.data]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Phones and tablets: two fingers zoom the page (not the whole app), and turning the phone fits it again ──
  useEffect(() => {
    const root = container.current;
    if (!root) return;
    let from: { distance: number; scale: number } | null = null;
    const distance = (t: TouchList) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
    const onTouchStart = (e: TouchEvent) => {
      from = e.touches.length === 2 && viewer.current ? { distance: distance(e.touches), scale: viewer.current.currentScale } : null;
    };
    const onTouchMove = (e: TouchEvent) => {
      const v = viewer.current;
      if (!from || !v || e.touches.length !== 2) return;
      e.preventDefault();
      const scale = Math.min(6, Math.max(0.3, (from.scale * distance(e.touches)) / from.distance));
      const factor = scale / v.currentScale;
      if (Math.abs(factor - 1) < 0.02) return;
      const [a, b] = [e.touches[0], e.touches[1]];
      // Drawn sharp once the fingers rest; until then the page is only stretched.
      const box = root.getBoundingClientRect();
      v.updateScale({ scaleFactor: factor, origin: [(a.clientX + b.clientX) / 2 - box.left, (a.clientY + b.clientY) / 2 - box.top], drawingDelay: 300 });
    };
    const onTouchEnd = () => (from = null);
    let width = root.clientWidth;
    const resized = new ResizeObserver(() => {
      const now = root.clientWidth;
      if (!now || now === width) return;
      width = now;
      const v = viewer.current;
      if (onPhone() && v?.currentScaleValue === 'page-width') v.currentScaleValue = 'page-width';
    });
    resized.observe(root);
    root.addEventListener('touchstart', onTouchStart, { passive: true });
    root.addEventListener('touchmove', onTouchMove, { passive: false });
    root.addEventListener('touchend', onTouchEnd);
    root.addEventListener('touchcancel', onTouchEnd);
    return () => {
      resized.disconnect();
      root.removeEventListener('touchstart', onTouchStart);
      root.removeEventListener('touchmove', onTouchMove);
      root.removeEventListener('touchend', onTouchEnd);
      root.removeEventListener('touchcancel', onTouchEnd);
    };
  }, []);

  // While drawing, text is not selectable and the cursor shows the tool.
  useEffect(() => {
    const root = container.current;
    if (!root) return;
    root.dataset.tool = props.tool;
    if (props.tool !== 'select') window.getSelection()?.removeAllRanges();
  }, [props.tool]);

  // ── Selection → pending highlights ──
  useEffect(() => {
    const root = container.current;
    if (!root) return;

    const pageViews = (): PageView[] => {
      const v = viewer.current;
      if (!v) return [];
      return Array.from({ length: v.pagesCount }, (_, i) => v.getPageView(i)).filter((pv) => pv?.div);
    };

    const read = () => {
      const sel = window.getSelection();
      if (!sel || sel.isCollapsed || sel.rangeCount === 0) return null;
      const range = sel.getRangeAt(0);
      if (!root.contains(range.commonAncestorContainer)) return null;
      const out: PendingHighlight[] = [];
      for (const pv of pageViews()) {
        const text = pv.div.querySelector('.textLayer') as HTMLElement | null;
        if (!text || !range.intersectsNode(text)) continue;
        // The part of the selection on this page.
        const part = document.createRange();
        part.selectNodeContents(text);
        if (range.compareBoundaryPoints(Range.START_TO_START, part) > 0) part.setStart(range.startContainer, range.startOffset);
        if (range.compareBoundaryPoints(Range.END_TO_END, part) < 0) part.setEnd(range.endContainer, range.endOffset);
        const exact = cleanSelectedText(rangeText(part));
        if (!exact) continue;
        const box = text.getBoundingClientRect();
        const vp = pv.viewport;
        const rects = [...part.getClientRects()].map((r) => {
          const [ax, ay] = vp.convertToPdfPoint(r.left - box.left, r.top - box.top) as number[];
          const [bx, by] = vp.convertToPdfPoint(r.right - box.left, r.bottom - box.top) as number[];
          return [ax, ay, bx, by] as Rect;
        });
        const before = document.createRange();
        before.setStart(text, 0);
        before.setEnd(part.startContainer, part.startOffset);
        const after = document.createRange();
        after.setStart(part.endContainer, part.endOffset);
        after.setEnd(text, text.childNodes.length);
        const prefixText = before.toString();
        out.push({
          page: pv.id,
          pageLabel: pv.pageLabel ?? null,
          rects: mergeLines(rects),
          text: exact,
          quote: {
            exact,
            prefix: cleanSelectedText(rangeText(before).slice(-40)),
            suffix: cleanSelectedText(rangeText(after).slice(0, 40)),
            start: prefixText.length,
            end: prefixText.length + part.toString().length,
          },
        });
      }
      return out.length ? { pending: out, anchor: [...range.getClientRects()].at(-1) ?? range.getBoundingClientRect() } : null;
    };

    let timer: ReturnType<typeof setTimeout> | undefined;
    const onSelectionChange = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        const r = read();
        latest.current.onSelection(r?.pending ?? null, r?.anchor ?? null);
      }, 120);
    };

    // A click (no selection) on a highlight opens it.
    /** The highlight (any of its pieces) under a point of the screen. */
    /** A shape or stroke near a point (in PDF points), with ~6 screen pixels of tolerance. */
    const drawingAt = (pv: PageView, x: number, y: number): { id: string; el: Element } | null => {
      const tolerance = 6 / (pv.viewport.scale || 1);
      const hit = latest.current.annotations.find(
        (a) => a.kind !== 'highlight' && a.kind !== 'comment' && a.page === pv.id && a.position && hitsDrawing(a.kind as DrawingKind, a.position as { box?: Rect; paths?: Point[][] }, [x, y], tolerance),
      );
      if (!hit) return null;
      return { id: hit.id, el: pv.div.querySelector(`.qipu-draw-layer [data-id="${hit.id}"]`) ?? pv.div };
    };

    const hitAt = (clientX: number, clientY: number, onlyDrawings = false): { id: string; el: Element } | null => {
      for (const pv of pageViews()) {
        const box = (pv.div as HTMLElement).getBoundingClientRect();
        if (clientX < box.left || clientX > box.right || clientY < box.top || clientY > box.bottom) continue;
        const [x, y] = toPdf(pv, clientX, clientY);
        const drawing = drawingAt(pv, x, y);
        if (drawing) return drawing;
        if (onlyDrawings) return null;
        const hit = latest.current.annotations.find((a) =>
          fragmentsOf(a).some((f) => f.page === pv.id && (f.rects as Rect[]).some((r) => contains(r, x, y))),
        );
        if (!hit) return null;
        const el = (pv.div.querySelector(`.qipu-hl[data-id="${hit.id}"]`) as HTMLElement | null) ?? pv.div;
        return { id: hit.id, el };
      }
      return null;
    };

    const onClick = (e: MouseEvent) => {
      if (latest.current.tool !== 'select') return;
      // Comments handle their own clicks (see the pointer handlers).
      if ((e.target as Element | null)?.closest?.('.qipu-comment')) return;
      const sel = window.getSelection();
      if (sel && !sel.isCollapsed) return;
      const hit = hitAt(e.clientX, e.clientY);
      if (hit) latest.current.onAnnotationClick(hit.id, hit.el.getBoundingClientRect());
    };

    let frame = 0;
    const onMove = (e: MouseEvent) => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const tool = latest.current.tool;
        const id = e.buttons || (tool !== 'select' && tool !== 'eraser') ? null : (hitAt(e.clientX, e.clientY, tool === 'eraser')?.id ?? null);
        if (id === hoverId.current) return;
        root.querySelectorAll('.qipu-hl-hover').forEach((el) => el.classList.remove('qipu-hl-hover'));
        root.querySelectorAll('.qipu-shape-hover').forEach((el) => el.classList.remove('qipu-shape-hover'));
        hoverId.current = id;
        if (id) root.querySelectorAll(`.qipu-hl[data-id="${id}"]`).forEach((el) => el.classList.add('qipu-hl-hover'));
        if (id) root.querySelectorAll(`.qipu-shape[data-id="${id}"]`).forEach((el) => el.classList.add('qipu-shape-hover'));
        root.classList.toggle('qipu-pdf-over-hl', !!id);
      });
    };

    // ── Drawing with the mouse, pen or finger (pointer events) ──
    let drawing: { pv: PageView; kind: Tool; start: Point; points: Point[]; preview: SVGSVGElement; erased: Set<string> } | null = null;
    const pageAt = (clientX: number, clientY: number): PageView | null =>
      pageViews().find((pv) => {
        const b = originOf(pv).getBoundingClientRect();
        return clientX >= b.left && clientX <= b.right && clientY >= b.top && clientY <= b.bottom;
      }) ?? null;

    const commentUnder = (clientX: number, clientY: number) =>
      (document.elementFromPoint(clientX, clientY)?.closest('.qipu-comment') as HTMLElement | null) ?? null;

    const erase = (e: PointerEvent) => {
      const c = commentUnder(e.clientX, e.clientY);
      const hit = c?.dataset.id ? { id: c.dataset.id } : hitAt(e.clientX, e.clientY, true);
      if (hit && drawing && !drawing.erased.has(hit.id)) {
        drawing.erased.add(hit.id);
        latest.current.onErase(hit.id);
      }
    };

    // Dragging a comment (a click without moving opens it).
    let moving: { id: string; pv: PageView; el: HTMLElement; x: number; y: number; left: number; top: number; moved: boolean } | null = null;

    const onPointerDown = (e: PointerEvent) => {
      const tool = latest.current.tool;
      if (e.button !== 0) return;
      const comment = tool !== 'eraser' ? ((e.target as Element | null)?.closest?.('.qipu-comment') as HTMLElement | null) : null;
      if (comment?.dataset.id) {
        const pv = pageAt(e.clientX, e.clientY);
        if (!pv) return;
        e.preventDefault();
        root.setPointerCapture(e.pointerId);
        const b = comment.getBoundingClientRect();
        moving = { id: comment.dataset.id, pv, el: comment, x: e.clientX, y: e.clientY, left: b.left, top: b.top, moved: false };
        return;
      }
      if (tool === 'select') return;
      const pv = pageAt(e.clientX, e.clientY);
      if (!pv) return;
      e.preventDefault();
      if (tool === 'text' || tool === 'comment') {
        latest.current.onPlaceComment({ page: pv.id, at: toPdf(pv, e.clientX, e.clientY), show: tool === 'text' ? 'text' : 'icon' });
        return;
      }
      root.setPointerCapture(e.pointerId);
      const start = toPdf(pv, e.clientX, e.clientY);
      const preview = svgEl('svg', { class: 'qipu-draw-preview', viewBox: '0 0 100 100', preserveAspectRatio: 'none' }) as SVGSVGElement;
      pv.div.appendChild(preview);
      drawing = { pv, kind: tool, start, points: [start], preview, erased: new Set() };
      if (tool === 'eraser') erase(e);
    };

    const onPointerMove = (e: PointerEvent) => {
      if (moving) {
        const dx = e.clientX - moving.x;
        const dy = e.clientY - moving.y;
        if (Math.hypot(dx, dy) > 3) moving.moved = true;
        if (moving.moved) moving.el.style.transform = `translate(${dx}px, ${dy}px)`;
        return;
      }
      if (!drawing) return;
      if (drawing.kind === 'eraser') return erase(e);
      const p = toPdf(drawing.pv, e.clientX, e.clientY);
      drawing.points.push(p);
      const kind: DrawingKind = drawing.kind === 'pen' ? 'ink' : (drawing.kind as DrawingKind);
      const position = kind === 'ink' ? { paths: [drawing.points] } : { box: boxFrom(drawing.start, p) };
      drawing.preview.replaceChildren(
        ...shapeElements(kind, position, pctOf(drawing.pv), { class: 'qipu-shape', stroke: latest.current.drawColor }),
      );
    };

    const onPointerUp = (e: PointerEvent) => {
      if (moving) {
        const m = moving;
        moving = null;
        if (root.hasPointerCapture(e.pointerId)) root.releasePointerCapture(e.pointerId);
        if (!m.moved || e.type === 'pointercancel') {
          m.el.style.transform = '';
          if (e.type !== 'pointercancel') latest.current.onAnnotationClick(m.id, m.el.getBoundingClientRect());
          return;
        }
        // Keep it on its page.
        const page = originOf(m.pv).getBoundingClientRect();
        const x = Math.min(Math.max(m.left + e.clientX - m.x, page.left), page.right - 12);
        const y = Math.min(Math.max(m.top + e.clientY - m.y, page.top), page.bottom - 12);
        latest.current.onMoveComment(m.id, toPdf(m.pv, x, y));
        return;
      }
      if (!drawing) return;
      const d = drawing;
      drawing = null;
      d.preview.remove();
      if (root.hasPointerCapture(e.pointerId)) root.releasePointerCapture(e.pointerId);
      if (d.kind === 'eraser') return;
      const end = toPdf(d.pv, e.clientX, e.clientY);
      if (d.kind === 'pen') {
        const path = simplifyPath([...d.points, end]);
        if (path.length) latest.current.onDraw({ kind: 'ink', page: d.pv.id, position: { paths: [path] } });
        return;
      }
      const box = boxFrom(d.start, end);
      // A plain click with a shape tool makes nothing (avoids stray tiny shapes).
      if (box[2] - box[0] < 4 && box[3] - box[1] < 4) return;
      latest.current.onDraw({ kind: d.kind as DrawingKind, page: d.pv.id, position: { box } });
    };

    root.addEventListener('pointerdown', onPointerDown);
    root.addEventListener('pointermove', onPointerMove);
    root.addEventListener('pointerup', onPointerUp);
    root.addEventListener('pointercancel', onPointerUp);
    document.addEventListener('selectionchange', onSelectionChange);
    root.addEventListener('click', onClick);
    root.addEventListener('mousemove', onMove);
    return () => {
      root.removeEventListener('pointerdown', onPointerDown);
      root.removeEventListener('pointermove', onPointerMove);
      root.removeEventListener('pointerup', onPointerUp);
      root.removeEventListener('pointercancel', onPointerUp);
      cancelAnimationFrame(frame);
      root.removeEventListener('mousemove', onMove);
      clearTimeout(timer);
      document.removeEventListener('selectionchange', onSelectionChange);
      root.removeEventListener('click', onClick);
    };
  }, []);

  useImperativeHandle(ref, () => ({
    scrollToAnnotation: (a) => {
      const v = viewer.current;
      if (!v || !a.page) return;
      const rects = a.position && 'rects' in a.position ? (a.position.rects as Rect[]) : [];
      const drawn = commentAt(a)?.at[1] ?? (a.kind !== 'highlight' && a.position ? drawingTop(a.position as { box?: Rect; paths?: Point[][] }) : null);
      const top = rects.length ? Math.max(...rects.map((r) => r[3])) + 40 : drawn !== null ? drawn + 40 : null;
      v.scrollPageIntoView({ pageNumber: a.page, destArray: top === null ? undefined : [null, { name: 'XYZ' }, null, top, null] });
    },
    scrollToPage: (page) => viewer.current?.scrollPageIntoView({ pageNumber: page }),
    zoomBy: (factor) => {
      const v = viewer.current;
      if (v) v.currentScale = Math.min(4, Math.max(0.3, v.currentScale * factor));
    },
    fitWidth: () => {
      if (viewer.current) viewer.current.currentScaleValue = 'page-width';
    },
    find: (query, options = {}) => {
      const q = query.trim();
      if (!eventBus.current) return;
      if (!q) {
        eventBus.current.dispatch('findbarclose', { source: null });
        latest.current.onFindCount(null);
        lastQuery.current = '';
        return;
      }
      const again = options.again && q === lastQuery.current;
      lastQuery.current = q;
      eventBus.current.dispatch('find', {
        source: null,
        type: again ? 'again' : '',
        query: q,
        caseSensitive: false,
        entireWord: false,
        highlightAll: true,
        findPrevious: !!options.previous,
        matchDiacritics: false,
      });
    },
    pdfLabel: (page) => viewer.current?.getPageView(page - 1)?.pageLabel ?? null,
    textIn: async (page, box) => {
      const d = doc.current;
      if (!d) return '';
      const content = await (await d.getPage(page)).getTextContent();
      const [x1, y1, x2, y2] = box;
      let out = '';
      for (const it of content.items as { str?: string; hasEOL?: boolean; transform?: number[]; width?: number; height?: number }[]) {
        if (!it.transform || !it.str) {
          if (it.hasEOL && out && !out.endsWith(' ')) out += ' ';
          continue;
        }
        // A piece of text counts when its middle is inside the box.
        const cx = it.transform[4] + (it.width ?? 0) / 2;
        const cy = it.transform[5] + (it.height ?? 0) / 2;
        if (cx < x1 || cx > x2 || cy < y1 || cy > y2) continue;
        out += it.str;
        if (it.hasEOL) out += ' ';
      }
      return cleanSelectedText(out.replace(/\s+/g, ' ').trim());
    },
    pageItems: async (page) => {
      const d = doc.current;
      if (!d || page < 1 || page > d.numPages) return [];
      const { items, styles } = await (await d.getPage(page)).getTextContent();
      return items.map((it: PageItem & { fontName?: string }) => ({ ...it, family: styles[it.fontName ?? '']?.fontFamily }));
    },
    searchAll: async (query, onProgress) => {
      const d = doc.current;
      const q = fold(query.trim());
      if (!d || !q) return [];
      const hits: SearchHit[] = [];
      for (let n = 1; n <= d.numPages; n++) {
        let t = texts.current.get(n);
        if (!t) {
          const content = await (await d.getPage(n)).getTextContent();
          let plain = '';
          let spaced = '';
          const map: number[] = [];
          for (const it of content.items as { str?: string; hasEOL?: boolean }[]) {
            for (const c of it.str ?? '') {
              map.push(spaced.length);
              plain += c;
              spaced += c;
            }
            if (it.hasEOL) spaced += ' ';
          }
          map.push(spaced.length);
          t = { plain, spaced, map };
          texts.current.set(n, t);
        }
        const hay = fold(t.plain);
        let k = 0;
        for (let i = hay.indexOf(q); i >= 0; i = hay.indexOf(q, i + q.length)) {
          const s0 = t.map[i];
          const s1 = t.map[i + q.length];
          hits.push({
            page: n,
            k: k++,
            before: t.spaced.slice(Math.max(0, s0 - 45), s0).replace(/\s+/g, ' '),
            match: t.spaced.slice(s0, s1),
            after: t.spaced.slice(s1, s1 + 45).replace(/\s+/g, ' '),
          });
        }
        if (n % 10 === 0) onProgress?.(n, d.numPages);
      }
      onProgress?.(d.numPages, d.numPages);
      return hits;
    },
    selectHit: async (hit, query) => {
      const v = viewer.current;
      if (!v) return;
      v.scrollPageIntoView({ pageNumber: hit.page });
      // Wait for the page's text layer (drawn when the page comes into view).
      let layer: HTMLElement | null = null;
      for (let tries = 0; tries < 40 && !layer?.childNodes.length; tries++) {
        layer = v.getPageView(hit.page - 1)?.div?.querySelector('.textLayer') ?? null;
        if (!layer?.childNodes.length) await new Promise((r) => setTimeout(r, 75));
      }
      if (!layer) return;
      const ranges = matchRanges(layer, query);
      const range = ranges[hit.k] ?? ranges.at(-1);
      if (!range) return;
      const sel = window.getSelection();
      sel?.removeAllRanges();
      sel?.addRange(range);
      (range.startContainer.parentElement as HTMLElement | null)?.scrollIntoView({ block: 'center' });
      for (let n = 1; n <= v.pagesCount; n++) drawSearch(n);
    },
    selectFound: () => {
      const hit = container.current?.querySelectorAll('.textLayer .highlight.selected');
      if (!hit?.length) return;
      const range = document.createRange();
      range.setStartBefore(hit[0]);
      range.setEndAfter(hit[hit.length - 1]);
      const sel = window.getSelection();
      sel?.removeAllRanges();
      sel?.addRange(range);
    },
  }));

  return (
    // pdf.js needs an absolutely positioned, scrolling container with the viewer inside.
    <div ref={container} className="qipu-pdf absolute inset-0 overflow-auto bg-sand">
      <div ref={inner} className="pdfViewer" />
    </div>
  );
});
