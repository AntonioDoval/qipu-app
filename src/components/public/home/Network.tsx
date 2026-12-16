'use client';

// The homepage's "canvas" (decided 2026-12-16, "show, don't tell"; it replaces the item-type cards
// and "Who it's for"): sample items tied the way Qipu ties them (citations [@key], [[links]],
// highlights and shared #tags), on a strip that slides sideways without end, so more and more
// items keep arriving, already tied in. A run of notes forms the middle thread; books and articles
// hang above it, sources from the field below. The strip is one tile repeated: the last note links
// to the first one of the next tile, so the loop has no seam. It only moves while on screen; with
// reduced motion it stands still.
//
// Everything is measured in em, so the whole strip scales with its font size (smaller on phones).

import { useTranslations } from 'next-intl';
import { ITEM_ICONS, KIND_COLORS } from '@/components/ui/icons';
import type { ItemKind } from '@/data/types';
import { HIGHLIGHT_DEFAULTS } from '@/lib/tokens';
import { useInView } from './useInView';

type NodeId =
  | 'arendt'
  | 'geertz'
  | 'federici'
  | 'bourdieu'
  | 'mauss'
  | 'note'
  | 'interview'
  | 'chapter'
  | 'matrix'
  | 'gift'
  | 'fieldnotes'
  | 'photo'
  | 'archive'
  | 'web'
  | 'interviewL';
type EdgeKind = 'cite' | 'link' | 'highlight' | 'tag';

/** Measured at a 14 px font; em() turns them into em. */
const TILE = 1500;
const HEIGHT = 470;
const CARD = 190;
const ROWS = [80, 235, 390];
/** Tiles side by side: one off screen to the left (so the loop has no seam) and enough to fill wide windows. */
const COPIES = 4;
const em = (v: number) => `${v / 14}em`;

/** Five items a row, 300 apart; the middle row sits halfway between the others. */
const NODES: { id: NodeId; kind: ItemKind; type: string; row: 0 | 1 | 2; col: number }[] = [
  { id: 'arendt', kind: 'bibliography', type: 'book', row: 0, col: 0 },
  { id: 'geertz', kind: 'bibliography', type: 'chapter', row: 0, col: 1 },
  { id: 'federici', kind: 'bibliography', type: 'book', row: 0, col: 2 },
  { id: 'bourdieu', kind: 'bibliography', type: 'book', row: 0, col: 3 },
  { id: 'mauss', kind: 'bibliography', type: 'article-journal', row: 0, col: 4 },
  { id: 'note', kind: 'note', type: 'note', row: 1, col: 0 },
  { id: 'interview', kind: 'source', type: 'interview', row: 1, col: 1 },
  { id: 'chapter', kind: 'note', type: 'note', row: 1, col: 2 },
  { id: 'matrix', kind: 'note', type: 'matrix', row: 1, col: 3 },
  { id: 'gift', kind: 'note', type: 'note', row: 1, col: 4 },
  { id: 'fieldnotes', kind: 'source', type: 'document', row: 2, col: 0 },
  { id: 'photo', kind: 'source', type: 'image', row: 2, col: 1 },
  { id: 'archive', kind: 'source', type: 'archival', row: 2, col: 2 },
  { id: 'web', kind: 'source', type: 'webpage', row: 2, col: 3 },
  { id: 'interviewL', kind: 'source', type: 'interview', row: 2, col: 4 },
];

const at = (id: NodeId, tile = 0): [number, number] => {
  const n = NODES.find((x) => x.id === id)!;
  return [tile * TILE + 100 + n.col * 300 + (n.row === 1 ? 150 : 0), ROWS[n.row]];
};

/** How they are tied. `next` means b is in the following tile. Labels only where there is room (between rows). */
const EDGES: { a: NodeId; b: NodeId; kind: EdgeKind; label?: string; next?: true }[] = [
  // the thread of notes
  { a: 'note', b: 'interview', kind: 'highlight' },
  { a: 'interview', b: 'chapter', kind: 'highlight' },
  { a: 'chapter', b: 'matrix', kind: 'link' },
  { a: 'matrix', b: 'gift', kind: 'link' },
  { a: 'gift', b: 'note', kind: 'link', next: true },
  // literature above
  { a: 'arendt', b: 'note', kind: 'cite', label: '[@arendt1958, p. 7]' },
  { a: 'geertz', b: 'note', kind: 'cite' },
  { a: 'federici', b: 'chapter', kind: 'cite', label: '[@federici2004]' },
  { a: 'bourdieu', b: 'chapter', kind: 'cite' },
  { a: 'mauss', b: 'gift', kind: 'cite', label: '[@mauss1925, p. 81]' },
  // the field below
  { a: 'fieldnotes', b: 'note', kind: 'highlight' },
  { a: 'photo', b: 'interview', kind: 'tag', label: 'tagPot' },
  { a: 'archive', b: 'chapter', kind: 'highlight' },
  { a: 'web', b: 'matrix', kind: 'highlight' },
  { a: 'interviewL', b: 'gift', kind: 'tag', label: 'tagGift' },
];

const YELLOW = HIGHLIGHT_DEFAULTS[0];

const EDGE_STYLE: Record<EdgeKind, { className: string; width: number; dash?: string }> = {
  cite: { className: 'stroke-ink/40', width: 1.4 },
  link: { className: 'stroke-kind-note/70', width: 1.5, dash: '6 5' },
  highlight: { className: '', width: 4 },
  tag: { className: 'stroke-stone', width: 1.8, dash: '0.5 5' },
};

/** An S-shaped line from a to b (sideways or downwards, whichever is longer) and its middle. */
function curve([x1, y1]: [number, number], [x2, y2]: [number, number]): { d: string; mid: [number, number] } {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const c = Math.abs(dx) > Math.abs(dy) ? `${x1 + dx / 2} ${y1} ${x2 - dx / 2} ${y2}` : `${x1} ${y1 + dy / 2} ${x2} ${y2 - dy / 2}`;
  return { d: `M${x1} ${y1} C${c} ${x2} ${y2}`, mid: [(x1 + x2) / 2, (y1 + y2) / 2] };
}

/** The small label on a line, looking like what it is in a note. */
function EdgeLabel({ kind, children }: { kind: EdgeKind; children: React.ReactNode }) {
  const base = 'whitespace-nowrap px-[0.55em] py-[0.15em] text-[0.82em] leading-snug';
  if (kind === 'tag') return <span className={`${base} rounded-full bg-sand text-ink/80`}>{children}</span>;
  return <span className={`${base} rounded border border-sand bg-surface font-mono text-sage`}>{children}</span>;
}

/** What a few cards show besides their title. */
function Extra({ id }: { id: NodeId }) {
  const t = useTranslations('home.net');
  const td = useTranslations('home.demo');
  if (id === 'interview')
    return (
      <span className="mt-[0.4em] block text-[0.9em] italic leading-snug">
        <span className="rounded-sm px-[0.15em]" style={{ background: `${YELLOW}99` }}>
          «{t('quote')}»
        </span>
      </span>
    );
  if (id === 'note')
    return (
      <span className="mt-[0.45em] flex gap-[0.35em]">
        {[td('tagWork'), td('tagCare')].map((tag) => (
          <span key={tag} className="whitespace-nowrap rounded-full bg-sand px-[0.55em] py-[0.1em] text-[0.8em] text-ink/80">
            #{tag}
          </span>
        ))}
      </span>
    );
  if (id === 'matrix')
    return (
      <span className="mt-[0.5em] grid grid-cols-2 gap-[0.3em]">
        {[0, 2, 3, 4].map((c) => (
          <span
            key={c}
            className="flex flex-col gap-[0.25em] border-l-2 py-[0.15em] pl-[0.4em]"
            style={{ borderColor: HIGHLIGHT_DEFAULTS[c] }}
          >
            <span className="h-[0.35em] w-full rounded-full bg-sand" />
            <span className="h-[0.35em] w-2/3 rounded-full bg-sand" />
          </span>
        ))}
      </span>
    );
  if (id === 'photo')
    return (
      <svg viewBox="0 0 160 46" className="mt-[0.5em] block h-auto w-full rounded" preserveAspectRatio="none">
        <rect width="160" height="46" className="fill-cream" />
        <circle cx="122" cy="13" r="6" className="fill-dust" />
        <path d="M0 46 L0 32 Q30 19 58 30 T118 26 T160 30 L160 46 Z" className="fill-dust" />
        <path d="M0 46 L0 39 Q40 30 80 37 T160 37 L160 46 Z" className="fill-stone/60" />
      </svg>
    );
  return null;
}

/** A card: its title, with the item's icon big, in its kind's colour, sticking out of the top-left corner. */
function Card({ id, kind, type }: { id: NodeId; kind: ItemKind; type: string }) {
  const t = useTranslations('home.net');
  const Icon = ITEM_ICONS[`${kind}/${type}`] ?? ITEM_ICONS[kind];
  return (
    <span className="relative block rounded-[0.85em] border border-sand bg-surface py-[0.8em] pl-[2.5em] pr-[0.8em] shadow-[0_1px_2px_rgb(0_0_0/0.04),0_6px_18px_-8px_rgb(0_0_0/0.18)]">
      <Icon
        size="3.2em"
        aria-hidden="true"
        className={`absolute -left-[1.15em] -top-[1.2em] drop-shadow-[0_2px_3px_rgb(0_0_0/0.18)] ${KIND_COLORS[kind]}`}
      />
      <span className="block font-display text-[1.08em] font-medium leading-snug text-ink">{t(`${id}.title`)}</span>
      <Extra id={id} />
    </span>
  );
}

/** One tile's lines, cards and labels, shifted to its place on the strip. */
function Tile({ tile }: { tile: number }) {
  const t = useTranslations('home.net');
  const label = (l: string) => (l === 'tagPot' ? `#${t('tagPot')}` : l === 'tagGift' ? `#${t('tagGift')}` : l);
  const lines = EDGES.map((e, i) => ({ ...e, i, ...curve(at(e.a, tile), at(e.b, e.next ? tile + 1 : tile)) }));
  return (
    <>
      <svg
        viewBox={`0 0 ${TILE * COPIES} ${HEIGHT}`}
        className="absolute left-0 top-0 overflow-visible"
        style={{ width: em(TILE * COPIES), height: em(HEIGHT) }}
      >
        {lines.map(({ i, d, kind }) => {
          const s = EDGE_STYLE[kind];
          return (
            <path
              key={i}
              d={d}
              fill="none"
              className={s.className}
              style={kind === 'highlight' ? { stroke: YELLOW, strokeOpacity: 0.75 } : undefined}
              strokeWidth={s.width}
              strokeDasharray={s.dash}
              strokeLinecap="round"
              vectorEffect="non-scaling-stroke"
            />
          );
        })}
      </svg>
      {NODES.map((n) => {
        const [x, y] = at(n.id, tile);
        return (
          <span key={n.id} className="absolute -translate-x-1/2 -translate-y-1/2" style={{ left: em(x), top: em(y), width: em(CARD) }}>
            <Card id={n.id} kind={n.kind} type={n.type} />
          </span>
        );
      })}
      {lines
        .filter((e) => e.label)
        .map(({ i, mid: [x, y], kind, label: l }) => (
          <span key={i} className="absolute -translate-x-1/2 -translate-y-1/2" style={{ left: em(x), top: em(y) }}>
            <EdgeLabel kind={kind}>{label(l!)}</EdgeLabel>
          </span>
        ))}
    </>
  );
}

export function Network({ className = '' }: { className?: string }) {
  const t = useTranslations('home.net');
  const [ref, inView] = useInView<HTMLDivElement>();
  return (
    // Full width of the window, fading out at both sides.
    <div
      ref={ref}
      data-inview={inView ? '' : undefined}
      role="img"
      aria-label={t('label')}
      className={`qh-net relative left-1/2 w-screen -translate-x-1/2 overflow-hidden text-[10px] sm:text-[12px] md:text-[14px] ${className}`}
      style={{ maskImage: 'linear-gradient(to right, transparent, black 9%, black 91%, transparent)' }}
    >
      <div
        aria-hidden="true"
        className="qh-stream relative"
        style={{ height: em(HEIGHT), width: em(TILE * COPIES), marginLeft: em(-TILE), ['--qh-tile' as string]: em(TILE) }}
      >
        {Array.from({ length: COPIES }, (_, k) => (
          <Tile key={k} tile={k} />
        ))}
      </div>
    </div>
  );
}

/** What the lines mean, and the colour of each kind of item. */
export function NetworkLegend() {
  const t = useTranslations('home.net');
  const tk = useTranslations('kinds');
  const KINDS: ItemKind[] = ['bibliography', 'source', 'note'];
  return (
    <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-3 text-[13px] text-sage">
      {KINDS.map((k) => {
        const Icon = ITEM_ICONS[k];
        return (
          <span key={k} className="flex items-center gap-1.5">
            <Icon size={16} className={KIND_COLORS[k]} aria-hidden="true" />
            {tk(k)}
          </span>
        );
      })}
      <span className="hidden h-4 w-px bg-dust sm:block" aria-hidden="true" />
      {(['cite', 'link', 'highlight', 'tag'] as const).map((k) => (
        <span key={k} className="flex items-center gap-2">
          <svg width="26" height="8" aria-hidden="true">
            <path
              d="M1 4 H25"
              className={EDGE_STYLE[k].className}
              style={k === 'highlight' ? { stroke: YELLOW } : undefined}
              strokeWidth={EDGE_STYLE[k].width}
              strokeDasharray={EDGE_STYLE[k].dash}
              strokeLinecap="round"
            />
          </svg>
          {t(`legend.${k}`)}
        </span>
      ))}
    </div>
  );
}
