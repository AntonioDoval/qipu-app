'use client';

// The homepage's "works with the tools you already use" (redrawn 2026-12-17): a flow, not a list.
// On the left, what you bring into Qipu; in the middle, Qipu with Google Drive under it, where your
// files live; on the right, what you take out. Each tool shows the open file formats involved, and
// dotted lines run from the tools into Qipu and out of it to the others (the dots move while the
// diagram is on screen, and stand still with reduced motion). The lines are drawn between the
// measured places of the cards, from lg up; below that the three parts stack, with arrows between.
// Names, not logos: other products' names are their owners' trademarks (the note below says so).

import { useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { cssVar, type ColorToken } from '@/lib/tokens';
import { ArrowDown, DriveIcon } from '@/components/ui/icons';
import { useInView } from './useInView';

const color = (token: ColorToken) => `var(${cssVar(token)})`;
/** The lines' colours: Qipu's three main colours, in turn. */
const COLORS = (['kindBibliography', 'kindSource', 'kindNote'] as const).map(color);

/** What comes in and what goes out, with the open formats involved (file extensions are not translated). */
const IN = [
  { key: 'zotero', formats: ['.bib'] },
  { key: 'paperpile', formats: ['.json'] },
  { key: 'docs', formats: [] },
  { key: 'pdf', formats: ['.pdf'] },
] as const;
const OUT = [
  { key: 'word', formats: ['.docx'] },
  { key: 'docs', formats: [] },
  { key: 'obsidian', formats: ['.md'] },
  { key: 'pdf', formats: ['.pdf'] },
  { key: 'managers', formats: ['.bib', '.json'] },
  { key: 'csl', formats: ['.csl'] },
] as const;

function Formats({ formats }: { formats: readonly string[] }) {
  if (!formats.length) return null;
  return (
    <span className="flex shrink-0 gap-1">
      {formats.map((f) => (
        <span key={f} className="rounded bg-sand/70 px-1.5 py-0.5 font-mono text-[11px] leading-none text-sage">
          {f}
        </span>
      ))}
    </span>
  );
}

/** One tool: its name, what goes through, its formats, and the dot its line starts or ends at. */
function Tool({
  name,
  detail,
  formats,
  side,
  dot,
  tint,
}: {
  name: string;
  detail: string;
  formats: readonly string[];
  side: 'in' | 'out';
  dot: (el: HTMLSpanElement | null) => void;
  tint: string;
}) {
  const mark = <span ref={dot} aria-hidden="true" className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: tint }} />;
  return (
    <li className="flex items-center gap-3 rounded-xl border border-sand bg-surface px-4 py-3">
      {side === 'out' && mark}
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="font-display text-[16.5px] font-medium leading-tight">{name}</span>
        <span className="text-[13px] leading-snug text-sage">{detail}</span>
      </span>
      <Formats formats={formats} />
      {side === 'in' && mark}
    </li>
  );
}

type Line = { d: string; tint: string };

export function ToolsFlow() {
  const t = useTranslations('home.tools');
  const [box, inView] = useInView<HTMLDivElement>();
  const hub = useRef<HTMLDivElement>(null);
  const ins = useRef<(HTMLSpanElement | null)[]>([]);
  const outs = useRef<(HTMLSpanElement | null)[]>([]);
  const [lines, setLines] = useState<Line[]>([]);

  // The lines, from each tool's dot to Qipu's card and from it to the others, wherever they are now.
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const wide = window.matchMedia('(min-width: 1024px)');
    const measure = () => {
      const c = hub.current;
      if (!wide.matches || !c) return setLines([]);
      const b = el.getBoundingClientRect();
      const h = c.getBoundingClientRect();
      const cy = h.top + h.height / 2 - b.top;
      const at = (d: HTMLSpanElement) => {
        const r = d.getBoundingClientRect();
        return { x: Math.round(r.left + r.width / 2 - b.left), y: Math.round(r.top + r.height / 2 - b.top) };
      };
      const curve = (x1: number, y1: number, x2: number, y2: number) => {
        const m = Math.round((x1 + x2) / 2);
        return `M${x1} ${y1} C${m} ${y1} ${m} ${y2} ${x2} ${y2}`;
      };
      const next: Line[] = [];
      const spread = (i: number, n: number) => Math.round(cy + (i - (n - 1) / 2) * 12);
      ins.current.forEach((d, i) => {
        if (!d) return;
        const p = at(d);
        next.push({ d: curve(p.x, p.y, Math.round(h.left - b.left), spread(i, IN.length)), tint: COLORS[i % 3] });
      });
      outs.current.forEach((d, i) => {
        if (!d) return;
        const p = at(d);
        next.push({ d: curve(Math.round(h.right - b.left), spread(i, OUT.length), p.x, p.y), tint: COLORS[(i + 1) % 3] });
      });
      setLines(next);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    wide.addEventListener('change', measure);
    return () => {
      ro.disconnect();
      wide.removeEventListener('change', measure);
    };
  }, [box]);

  const head = (text: string) => <p className="mb-3 font-mono text-[11px] uppercase tracking-wider text-stone lg:text-[12px]">{text}</p>;

  return (
    <div
      ref={box}
      data-inview={inView || undefined}
      className="qh-tools relative mt-10 flex flex-col gap-5 lg:mt-14 lg:grid lg:grid-cols-[minmax(0,1fr)_250px_minmax(0,1fr)] lg:items-center lg:gap-x-16 xl:gap-x-24"
    >
      {lines.length > 0 && (
        <svg aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full overflow-visible">
          {lines.map((l, i) => (
            <g key={i}>
              <path d={l.d} fill="none" strokeWidth="1.5" className="stroke-dust" />
              <path d={l.d} fill="none" stroke={l.tint} strokeWidth="3.5" strokeLinecap="round" strokeDasharray="0 8" className="qh-flow" />
            </g>
          ))}
        </svg>
      )}

      <div className="relative">
        {head(t('bring'))}
        <ul className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-1">
          {IN.map((tool, i) => (
            <Tool
              key={tool.key}
              side="in"
              name={t(`in.${tool.key}.name`)}
              detail={t(`in.${tool.key}.detail`)}
              formats={tool.formats}
              tint={COLORS[i % 3]}
              dot={(el) => {
                ins.current[i] = el;
              }}
            />
          ))}
        </ul>
      </div>

      <ArrowDown aria-hidden="true" size={22} className="mx-auto text-stone lg:hidden" />

      <div className="relative flex flex-col items-center">
        <div ref={hub} className="w-full max-w-[250px] rounded-2xl bg-ink px-8 py-7 text-center text-paper shadow-lg">
          <p className="font-display text-[44px] font-semibold leading-none tracking-tight">Qipu</p>
          <p className="mt-2 text-[13px] leading-snug opacity-70">{t('center')}</p>
        </div>
        <span aria-hidden="true" className="h-6 w-px bg-dust" />
        <div className="flex w-full max-w-[250px] flex-col items-center gap-1.5 rounded-xl border border-sand bg-surface px-4 py-3 text-center">
          <span className="flex items-center gap-1.5 font-display text-[16.5px] font-medium">
            <DriveIcon size={17} aria-hidden="true" className="text-sage" />
            Google Drive
          </span>
          <span className="text-[13px] leading-snug text-sage">{t('driveDetail')}</span>
          <Formats formats={['.pdf', '.md']} />
        </div>
      </div>

      <ArrowDown aria-hidden="true" size={22} className="mx-auto text-stone lg:hidden" />

      <div className="relative">
        {head(t('take'))}
        <ul className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-1">
          {OUT.map((tool, i) => (
            <Tool
              key={tool.key}
              side="out"
              name={t(`out.${tool.key}.name`)}
              detail={t(`out.${tool.key}.detail`)}
              formats={tool.formats}
              tint={COLORS[(i + 1) % 3]}
              dot={(el) => {
                outs.current[i] = el;
              }}
            />
          ))}
        </ul>
      </div>
    </div>
  );
}
