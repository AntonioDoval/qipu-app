'use client';

// A row of badges that never wraps onto a second line (spec §4, Selection bar): the badges that fit,
// then "+N" for the rest (a click lists them), then `tail` (Clear filters). Each badge is measured
// in a hidden copy of the row, and the row is fitted again whenever its width changes.

import { useLayoutEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Popover } from '@/components/ui/Popover';

const GAP = 6; // gap-1.5

export function FitRow({ badges, tail }: { badges: { key: string; node: React.ReactNode }[]; tail?: React.ReactNode }) {
  const t = useTranslations('library');
  const box = useRef<HTMLDivElement>(null);
  const ruler = useRef<HTMLDivElement>(null);
  // How many badges show; the tail goes into "+N" too when even that does not fit.
  const [fit, setFit] = useState({ shown: badges.length, tailInside: false });
  const keys = badges.map((b) => b.key).join('\n');

  useLayoutEffect(() => {
    const el = box.current;
    const measure = ruler.current;
    if (!el || !measure) return;
    const compute = () => {
      const room = el.clientWidth;
      const parts = [...measure.children].map((c) => c.getBoundingClientRect().width);
      // The ruler holds every badge, then a "+99" pill, then the tail (if any).
      const badgeWidths = parts.slice(0, badges.length);
      const more = parts[badges.length] ?? 0;
      const tailWidth = tail ? (parts[badges.length + 1] ?? 0) : 0;
      const width = (ws: number[]) => ws.reduce((sum, w) => sum + w, 0) + Math.max(0, ws.length - 1) * GAP;
      const all = width([...badgeWidths, ...(tail ? [tailWidth] : [])]);
      if (all <= room) return setFit({ shown: badges.length, tailInside: false });
      for (let k = badges.length - 1; k >= 0; k--) {
        if (width([...badgeWidths.slice(0, k), more, ...(tail ? [tailWidth] : [])]) <= room) return setFit({ shown: k, tailInside: false });
      }
      setFit({ shown: 0, tailInside: !!tail && more + GAP + tailWidth > room });
    };
    compute();
    const watch = new ResizeObserver(compute);
    watch.observe(el);
    watch.observe(measure);
    return () => watch.disconnect();
    // `keys` stands for the badges (their content is measured by the ruler itself).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [keys, !!tail]);

  const shown = Math.min(fit.shown, badges.length);
  const hidden = badges.slice(shown);

  return (
    <div ref={box} className="relative flex min-w-0 flex-1 items-center justify-end gap-1.5">
      {/* The ruler: the same badges, out of sight, to measure. */}
      <div ref={ruler} aria-hidden className="pointer-events-none invisible absolute right-0 top-0 flex gap-1.5 whitespace-nowrap">
        {badges.map((b) => (
          <span key={b.key} className="inline-flex shrink-0">
            {b.node}
          </span>
        ))}
        <span className={moreClass}>+99</span>
        {tail && <span className="inline-flex shrink-0">{tail}</span>}
      </div>
      {badges.slice(0, shown).map((b) => (
        <span key={b.key} className="inline-flex shrink-0">
          {b.node}
        </span>
      ))}
      {(hidden.length > 0 || fit.tailInside) && (
        <Popover
          align="right"
          button={() => (hidden.length ? `+${hidden.length}` : '…')}
          buttonLabel={t('moreBadges', { count: hidden.length })}
          title={t('moreBadges', { count: hidden.length })}
          buttonClassName={`${moreClass} hover:border-stone aria-expanded:border-accent2`}
          panelClassName="w-80 whitespace-normal p-2"
        >
          <div className="flex flex-wrap items-center gap-1.5">
            {hidden.map((b) => (
              <span key={b.key} className="inline-flex">
                {b.node}
              </span>
            ))}
            {fit.tailInside && tail}
          </div>
        </Popover>
      )}
      {tail && !fit.tailInside && <span className="inline-flex shrink-0">{tail}</span>}
    </div>
  );
}

const moreClass = 'inline-flex shrink-0 items-center rounded-full border border-dust bg-surface px-2 py-px font-mono text-[11.5px] text-accent';
