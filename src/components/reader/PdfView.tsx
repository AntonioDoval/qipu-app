'use client';

// The PDF itself, shown with pdf.js's own viewer (only visible pages are drawn, so long books
// stay fast; the text layer makes text selectable). Qipu adds one layer per page for highlights,
// placed under the text so selection keeps working. Positions are PDF points (see geometry.ts).

import 'pdfjs-dist/web/pdf_viewer.css';
import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import type { Annotation, TextQuote } from '@/data';
import { cleanSelectedText, contains, mergeLines, type Rect } from './geometry';

/** A text selection ready to become a highlight (one per page it covers). */
export interface PendingHighlight {
  page: number;
  pageLabel: string | null;
  rects: Rect[];
  text: string;
  quote: TextQuote;
}

export interface PdfHandle {
  scrollToAnnotation: (a: Annotation) => void;
  scrollToPage: (page: number) => void;
  zoomBy: (factor: number) => void;
  fitWidth: () => void;
  find: (query: string, options?: { again?: boolean; previous?: boolean }) => void;
  /** Select the current search hit, so 1–5 can highlight it. */
  selectFound: () => void;
}

export interface PageInfo {
  page: number;
  pages: number;
  label: string | null;
  scale: number;
}

interface Props {
  data: Uint8Array;
  annotations: Annotation[];
  /** Hex colors of slots 1–5. */
  colors: string[];
  selectedId: string | null;
  onReady: (info: PageInfo) => void;
  onPage: (info: PageInfo) => void;
  onSelection: (pending: PendingHighlight[] | null, anchor: DOMRect | null) => void;
  onAnnotationClick: (id: string, anchor: DOMRect) => void;
  onFindCount: (count: { current: number; total: number } | null) => void;
  onError: (message: string) => void;
}

/* eslint-disable @typescript-eslint/no-explicit-any -- pdf.js's viewer classes are loosely typed */
type Viewer = any;
type PageView = any;

const LAYER = 'qipu-hl-layer';

export const PdfView = forwardRef<PdfHandle, Props>(function PdfView(props, ref) {
  const container = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const viewer = useRef<Viewer>(null);
  const eventBus = useRef<any>(null);
  const lastQuery = useRef('');
  // Latest props for pdf.js callbacks (they are registered once).
  const latest = useRef(props);
  useEffect(() => {
    latest.current = props;
  });

  // ── Highlights layer ──
  const drawPage = (pageNumber: number) => {
    const v = viewer.current;
    const pv: PageView = v?.getPageView(pageNumber - 1);
    if (!pv?.div || !pv.viewport) return;
    const { annotations, colors, selectedId } = latest.current;
    const mine = annotations.filter((a) => a.page === pageNumber && a.position && 'rects' in a.position);
    let layer = pv.div.querySelector(`.${LAYER}`) as HTMLDivElement | null;
    if (!mine.length) {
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
    layer.replaceChildren(
      ...mine.flatMap((a) =>
        (a.position as { rects: Rect[] }).rects.map((r) => {
          // Two corners, PDF points → screen pixels at the current zoom.
          const [x1, y1] = vp.convertToViewportPoint(r[0], r[1]) as number[];
          const [x2, y2] = vp.convertToViewportPoint(r[2], r[3]) as number[];
          const el = document.createElement('div');
          el.className = a.id === selectedId ? 'qipu-hl qipu-hl-selected' : 'qipu-hl';
          el.dataset.id = a.id;
          el.style.left = `${(Math.min(x1, x2) / vp.width) * 100}%`;
          el.style.top = `${(Math.min(y1, y2) / vp.height) * 100}%`;
          el.style.width = `${(Math.abs(x2 - x1) / vp.width) * 100}%`;
          el.style.height = `${(Math.abs(y2 - y1) / vp.height) * 100}%`;
          el.style.background = colors[a.color - 1] ?? colors[0];
          return el;
        }),
      ),
    );
  };

  const drawAll = () => {
    const v = viewer.current;
    if (!v) return;
    for (let n = 1; n <= v.pagesCount; n++) drawPage(n);
  };

  // Redraw when annotations, colors or the selected one change.
  useEffect(drawAll, [props.annotations, props.colors, props.selectedId]);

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
        pdfjs.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs';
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
        });
        linkService.setViewer(v);
        viewer.current = v;
        eventBus.current = bus;
        bus.on('pagesinit', () => {
          v.currentScaleValue = 'page-width';
          latest.current.onReady(info());
        });
        bus.on('pagechanging', () => latest.current.onPage(info()));
        bus.on('scalechanging', () => latest.current.onPage(info()));
        bus.on('pagerendered', (e: { pageNumber: number }) => drawPage(e.pageNumber));
        bus.on('textlayerrendered', (e: { pageNumber: number }) => drawPage(e.pageNumber));
        bus.on('updatefindmatchescount', (e: { matchesCount: { current: number; total: number } }) =>
          latest.current.onFindCount(e.matchesCount),
        );
        bus.on('updatefindcontrolstate', (e: { matchesCount: { current: number; total: number } }) =>
          latest.current.onFindCount(e.matchesCount),
        );
        // pdf.js may take ownership of the bytes: give it a copy.
        task = pdfjs.getDocument({ data: props.data.slice() });
        const doc = await task.promise;
        if (cancelled) return;
        v.setDocument(doc);
        linkService.setDocument(doc);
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
  }, [props.data]);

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
        const exact = cleanSelectedText(part.toString());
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
            prefix: cleanSelectedText(prefixText.slice(-40)),
            suffix: cleanSelectedText(after.toString().slice(0, 40)),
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
    const onClick = (e: MouseEvent) => {
      const sel = window.getSelection();
      if (sel && !sel.isCollapsed) return;
      for (const pv of pageViews()) {
        const box = (pv.div as HTMLElement).getBoundingClientRect();
        if (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom) continue;
        const text = pv.div.querySelector('.textLayer') as HTMLElement | null;
        const origin = (text ?? pv.div).getBoundingClientRect();
        const [x, y] = pv.viewport.convertToPdfPoint(e.clientX - origin.left, e.clientY - origin.top) as number[];
        const hit = latest.current.annotations.find(
          (a) => a.page === pv.id && a.position && 'rects' in a.position && a.position.rects.some((r) => contains(r as Rect, x, y)),
        );
        if (hit) {
          const el = pv.div.querySelector(`.qipu-hl[data-id="${hit.id}"]`) as HTMLElement | null;
          latest.current.onAnnotationClick(hit.id, (el ?? pv.div).getBoundingClientRect());
        }
        return;
      }
    };

    document.addEventListener('selectionchange', onSelectionChange);
    root.addEventListener('click', onClick);
    return () => {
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
      const top = rects.length ? Math.max(...rects.map((r) => r[3])) + 40 : null;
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
