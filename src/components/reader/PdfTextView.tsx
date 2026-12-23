'use client';

// The phone's Text view: the PDF's words as running text at a comfortable size, over the page itself
// (which stays loaded below). It starts at the page being read and goes on page by page while one
// scrolls. For reading only: highlights are made on the page.

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Minus, Plus } from '@/components/ui/icons';
import { reflow, type PageItem, type Paragraph } from '@/lib/pdf/reflow';
import { useStored } from '@/lib/useStored';

const SIZES = [15, 16.5, 18, 20, 22.5, 25];
const DEFAULT_SIZE = 2;
/** More pages are added when this many screens are left below. */
const AHEAD = 2;

export function PdfTextView(props: {
  start: number;
  pages: number;
  items: (page: number) => Promise<PageItem[]>;
  label: (page: number) => string;
  /** The page at the top of the screen. */
  onPage: (page: number) => void;
}) {
  const t = useTranslations('phone');
  const tText = useTranslations('textReader');
  const [size, setSize] = useStored<number>('qipu.phone.textSize', DEFAULT_SIZE);
  const step = Math.min(SIZES.length - 1, Math.max(0, Math.round(size)));
  const [sizing, setSizing] = useState(false);
  /** The size button leaves while one reads on, and comes back on scrolling up. */
  const [away, setAway] = useState(false);
  const wasAt = useRef(0);
  const [read, setRead] = useState<{ page: number; text: Paragraph[] }[]>([]);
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
        const text = reflow(await items(page));
        if (above) keep.current = box.current ? box.current.scrollHeight - box.current.scrollTop : null;
        setRead((was) => (was.some((p) => p.page === page) ? was : above ? [{ page, text }, ...was] : [...was, { page, text }]));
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

  const button = 'grid size-11 place-items-center rounded-lg disabled:opacity-30';
  return (
    <div className="absolute inset-0 z-10 bg-surface">
      <div ref={box} onScroll={onScroll} className="h-full overflow-y-auto overscroll-contain px-6 pb-16" style={{ fontSize: SIZES[step], lineHeight: 1.65 }}>
        {(read[0]?.page ?? 1) > 1 && (
          <button type="button" onClick={() => void load(read[0].page - 1, true)} className="mt-4 h-11 text-[15px] text-accent">
            {t('previousPage')}
          </button>
        )}
        {read.map(({ page, text }) => (
          <section key={page} data-page={page} className="[overflow-wrap:anywhere]">
            <p className="flex items-center gap-3 pb-1 pr-12 pt-5 font-mono text-[12px] text-sage">
              p. {props.label(page)}
              <span aria-hidden className="h-px flex-1 bg-dust" />
            </p>
            {text.length === 0 && <p className="py-2 text-[15px] italic text-sage">{t('noTextHere')}</p>}
            {text.map((p, i) =>
              p.kind === 'heading' ? (
                <h2 key={i} className="mb-2 mt-5 font-display text-[1.2em] font-semibold leading-snug">
                  {p.text}
                </h2>
              ) : (
                <p key={i} className={p.kind === 'small' ? 'my-3 text-[0.85em] leading-[1.55] text-sage' : 'my-4'}>
                  {p.text}
                </p>
              ),
            )}
          </section>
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
