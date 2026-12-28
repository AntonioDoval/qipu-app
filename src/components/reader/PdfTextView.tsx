'use client';

// The phone's Text view: the PDF's words as running text at a comfortable size, over the page itself
// (which stays loaded below). It starts at the page being read and goes on page by page while one
// scrolls. Selected text becomes a highlight on the page itself (lib/pdf/textPlaces.ts), and the
// page's highlights show here too. Shapes, drawings and comments are only on the page.

import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Minus, Plus } from '@/components/ui/icons';
import type { Annotation } from '@/data';
import { reflow, type PageItem, type Paragraph } from '@/lib/pdf/reflow';
import { highlightFrom, markedParts, type Measure, type Part, type Stretch } from '@/lib/pdf/textPlaces';
import { annotationColor } from '@/lib/pdfColors';
import { useStored } from '@/lib/useStored';
import { fragmentsOf, type Rect } from './geometry';
import type { PendingHighlight } from './PdfView';

const SIZES = [15, 16.5, 18, 20, 22.5, 25];
const DEFAULT_SIZE = 2;
/** More pages are added when this many screens are left below. */
const AHEAD = 2;

interface PageOfText {
  page: number;
  items: PageItem[];
  text: Paragraph[];
}
interface Mark {
  id: string;
  rects: Rect[];
  color: string;
}
const NO_MARKS: Mark[] = [];

let pen: CanvasRenderingContext2D | null = null;
/** How wide the browser draws some text, as pdf.js does to place the page's own selectable text. */
const measure: Measure = (text, family) => {
  pen ??= document.createElement('canvas').getContext('2d');
  if (!pen) return text.length;
  const font = `30px ${family}`;
  if (pen.font !== font) pen.font = font;
  return pen.measureText(text).width;
};

/** How many letters of an element come before a point in it. */
function lettersBefore(el: Element, node: Node, offset: number): number {
  const range = document.createRange();
  range.selectNodeContents(el);
  range.setEnd(node, offset);
  return range.toString().length;
}

/** The selected text of each page it covers, as highlights on those pages. */
function readSelection(box: HTMLElement, read: PageOfText[]): { list: PendingHighlight[]; anchor: DOMRect } | null {
  const sel = window.getSelection();
  if (!sel || sel.isCollapsed || sel.rangeCount === 0) return null;
  const range = sel.getRangeAt(0);
  if (!range.intersectsNode(box)) return null;
  const list = [...box.querySelectorAll<HTMLElement>('[data-page]')].flatMap((section): PendingHighlight[] => {
    const own = range.intersectsNode(section) && read.find((p) => p.page === Number(section.dataset.page));
    if (!own) return [];
    const chosen = [...section.querySelectorAll<HTMLElement>('[data-paragraph]')].flatMap((el): Stretch[] => {
      if (!range.intersectsNode(el)) return [];
      const start = el.contains(range.startContainer) ? lettersBefore(el, range.startContainer, range.startOffset) : 0;
      const end = el.contains(range.endContainer) ? lettersBefore(el, range.endContainer, range.endOffset) : (el.textContent?.length ?? 0);
      return end > start ? [{ paragraph: Number(el.dataset.paragraph), start, end }] : [];
    });
    const made = chosen.length ? highlightFrom(own.items, own.text, chosen, measure) : null;
    return made ? [{ page: own.page, pageLabel: null, ...made }] : [];
  });
  return list.length ? { list, anchor: range.getBoundingClientRect() } : null;
}

/** One page of the text. It is drawn again only when its own highlights change, so a selection in it holds. */
const PageText = memo(function PageText(props: { page: PageOfText; label: string; marks: Mark[]; selectedId: string | null }) {
  const t = useTranslations('phone');
  const { page, marks, selectedId } = props;
  const parts = useMemo(() => markedParts(page.items, page.text, marks, measure), [page, marks]);
  const words = (list: Part[]) =>
    list.map(({ text, id }, i) =>
      id === null ? (
        text
      ) : (
        <mark
          key={i}
          data-id={id}
          className={`qipu-text-hl ${id === selectedId ? 'qipu-text-hl-selected' : ''}`}
          style={{ '--c': marks.find((m) => m.id === id)?.color } as React.CSSProperties}
        >
          {text}
        </mark>
      ),
    );
  return (
    <section data-page={page.page} className="[overflow-wrap:anywhere]">
      <p className="flex select-none items-center gap-3 pb-1 pr-12 pt-5 font-mono text-[12px] text-sage">
        p. {props.label}
        <span aria-hidden className="h-px flex-1 bg-dust" />
      </p>
      {page.text.length === 0 && <p className="py-2 text-[15px] italic text-sage">{t('noTextHere')}</p>}
      {page.text.map((p, i) =>
        p.kind === 'heading' ? (
          <h2 key={i} data-paragraph={i} className="mb-2 mt-5 font-text text-[1.2em] font-semibold leading-snug">
            {words(parts[i])}
          </h2>
        ) : (
          <p key={i} data-paragraph={i} className={p.kind === 'small' ? 'my-3 text-[0.85em] leading-[1.55] text-sage' : 'my-4'}>
            {words(parts[i])}
          </p>
        ),
      )}
    </section>
  );
});

export function PdfTextView(props: {
  start: number;
  pages: number;
  items: (page: number) => Promise<PageItem[]>;
  label: (page: number) => string;
  /** The page at the top of the screen. */
  onPage: (page: number) => void;
  annotations: Annotation[];
  /** Hex colors of slots 1–5. */
  colors: string[];
  selectedId: string | null;
  onSelection: (pending: PendingHighlight[] | null, anchor: DOMRect | null) => void;
  onAnnotationClick: (id: string, anchor: DOMRect) => void;
}) {
  const t = useTranslations('phone');
  const tText = useTranslations('textReader');
  const [size, setSize] = useStored<number>('qipu.phone.textSize', DEFAULT_SIZE);
  const step = Math.min(SIZES.length - 1, Math.max(0, Math.round(size)));
  const [sizing, setSizing] = useState(false);
  /** The size button leaves while one reads on, and comes back on scrolling up. */
  const [away, setAway] = useState(false);
  const wasAt = useRef(0);
  const [read, setRead] = useState<PageOfText[]>([]);
  const box = useRef<HTMLDivElement>(null);
  const loading = useRef(false);
  /** What was below the top of the screen before earlier pages were put above it. */
  const keep = useRef<number | null>(null);
  const { items, pages, start, onPage } = props;
  const [first] = useState(start);

  const load = useCallback(
    async (page: number, above = false) => {
      if (loading.current || page < 1 || page > pages) return;
      loading.current = true;
      try {
        const pieces = await items(page);
        const own = { page, items: pieces, text: reflow(pieces) };
        if (above) keep.current = box.current ? box.current.scrollHeight - box.current.scrollTop : null;
        setRead((was) => (was.some((p) => p.page === page) ? was : above ? [own, ...was] : [...was, own]));
      } finally {
        loading.current = false;
      }
    },
    [items, pages],
  );

  // The first page, and more while there is not enough below.
  const last = read.at(-1)?.page ?? first - 1;
  const more = useCallback(() => {
    const el = box.current;
    if (el && el.scrollHeight - el.scrollTop < (1 + AHEAD) * el.clientHeight) void load(last + 1);
  }, [load, last]);
  useEffect(more, [more, read]);

  useLayoutEffect(() => {
    if (keep.current === null || !box.current) return;
    box.current.scrollTop = box.current.scrollHeight - keep.current;
    keep.current = null;
  }, [read]);

  const onScroll = () => {
    more();
    const el = box.current;
    if (!el) return;
    const moved = el.scrollTop - wasAt.current;
    if (Math.abs(moved) > 6) {
      setAway(moved > 0 && el.scrollTop > 40);
      wasAt.current = el.scrollTop;
    }
    const top = el.getBoundingClientRect().top + 60;
    let at = read[0]?.page;
    for (const s of el.querySelectorAll<HTMLElement>('[data-page]')) if (s.getBoundingClientRect().top <= top) at = Number(s.dataset.page);
    if (at) onPage(at);
  };

  // ── Selected text → highlights waiting for a color ──
  const latest = useRef({ read, onSelection: props.onSelection });
  useEffect(() => {
    latest.current = { read, onSelection: props.onSelection };
  });
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const onChange = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        const found = box.current && readSelection(box.current, latest.current.read);
        latest.current.onSelection(found?.list ?? null, found?.anchor ?? null);
      }, 120);
    };
    document.addEventListener('selectionchange', onChange);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('selectionchange', onChange);
    };
  }, []);

  /** The highlights of each page (all the pieces of the ones continued elsewhere). */
  const marks = useMemo(() => {
    const byPage = new Map<number, Mark[]>();
    for (const a of props.annotations) {
      if (a.kind !== 'highlight') continue;
      for (const f of fragmentsOf(a)) byPage.set(f.page, [...(byPage.get(f.page) ?? []), { id: a.id, rects: f.rects as Rect[], color: annotationColor(a, props.colors) }]);
    }
    return byPage;
  }, [props.annotations, props.colors]);

  /** A tap (nothing selected) on a highlight opens it. */
  const onClick = (e: React.MouseEvent) => {
    const mark = (e.target as Element).closest<HTMLElement>('mark[data-id]');
    if (mark?.dataset.id && window.getSelection()?.isCollapsed !== false) props.onAnnotationClick(mark.dataset.id, mark.getBoundingClientRect());
  };

  const button = 'grid size-11 place-items-center rounded-lg disabled:opacity-30';
  return (
    <div className="absolute inset-0 z-10 bg-surface">
      <div ref={box} onScroll={onScroll} onClick={onClick} className="h-full overflow-y-auto overscroll-contain px-6 pb-16 font-text" style={{ fontSize: SIZES[step], lineHeight: 1.65 }}>
        {(read[0]?.page ?? 1) > 1 && (
          <button type="button" onClick={() => void load(read[0].page - 1, true)} className="mt-4 h-11 text-[15px] text-accent">
            {t('previousPage')}
          </button>
        )}
        {read.map((p) => (
          <PageText key={p.page} page={p} label={props.label(p.page)} marks={marks.get(p.page) ?? NO_MARKS} selectedId={props.selectedId} />
        ))}
      </div>
      <div className={`absolute right-2 top-2 flex rounded-[10px] border border-dust bg-surface shadow-sm transition-opacity ${away && !sizing ? 'pointer-events-none opacity-0' : ''}`}>
        {sizing && (
          <>
            <button type="button" className={button} aria-label={tText('zoomOut')} disabled={step === 0} onClick={() => setSize(step - 1)}>
              <Minus size={18} />
            </button>
            <button type="button" className={button} aria-label={tText('zoomIn')} disabled={step === SIZES.length - 1} onClick={() => setSize(step + 1)}>
              <Plus size={18} />
            </button>
          </>
        )}
        <button type="button" className={`${button} text-[17px]`} aria-label={t('textSize')} aria-expanded={sizing} onClick={() => setSizing(!sizing)}>
          Aa
        </button>
      </div>
    </div>
  );
}
