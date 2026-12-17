'use client';

// The homepage's "canvas" (decided 2026-12-16, "show, don't tell"; it replaces the item-type cards
// and "Who it's for"): sample items tied the way Qipu ties them (citations [@key], [[links]],
// highlights and shared #tags), scattered on a strip that slides sideways without end, so more and
// more items keep arriving, already tied in. Books, sources and notes are mixed and loosely placed,
// a little tilted, like a desk (2026-12-17: "more chaotic, not in rows"). The strip is one tile
// repeated; a few lines run into the next tile, so the loop has no seam. It only moves while on
// screen; with reduced motion it stands still.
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
const HEIGHT = 520;
const CARD = 190;
/** Tiles side by side: one off screen to the left (so the loop has no seam) and enough to fill wide windows. */
const COPIES = 4;
const em = (v: number) => `${v / 14}em`;

/** Placed by hand so nothing overlaps, but with no rows or columns; `tilt` in degrees. */
const NODES: { id: NodeId; kind: ItemKind; type: string; x: number; y: number; tilt: number }[] = [
  { id: 'note', kind: 'note', type: 'note', x: 110, y: 210, tilt: -1.5 },
  { id: 'arendt', kind: 'bibliography', type: 'book', x: 300, y: 70, tilt: 1.2 },
  { id: 'interview', kind: 'source', type: 'interview', x: 330, y: 330, tilt: 2 },
  { id: 'bourdieu', kind: 'bibliography', type: 'book', x: 440, y: 475, tilt: -2.2 },
  { id: 'fieldnotes', kind: 'source', type: 'document', x: 560, y: 190, tilt: -0.8 },
  { id: 'matrix', kind: 'note', type: 'matrix', x: 660, y: 400, tilt: 1.4 },
  { id: 'geertz', kind: 'bibliography', type: 'chapter', x: 690, y: 60, tilt: -1.8 },
  { id: 'chapter', kind: 'note', type: 'note', x: 850, y: 250, tilt: 0.9 },
  { id: 'photo', kind: 'source', type: 'image', x: 930, y: 440, tilt: -2.5 },
  { id: 'federici', kind: 'bibliography', type: 'book', x: 1020, y: 100, tilt: 2.1 },
  { id: 'archive', kind: 'source', type: 'archival', x: 1130, y: 315, tilt: -1.2 },
  { id: 'gift', kind: 'note', type: 'note', x: 1300, y: 200, tilt: 1.7 },
  { id: 'mauss', kind: 'bibliography', type: 'article-journal', x: 1360, y: 55, tilt: -1 },
  { id: 'web', kind: 'source', type: 'webpage', x: 1310, y: 430, tilt: 2.4 },
  { id: 'interviewL', kind: 'source', type: 'interview', x: 1460, y: 320, tilt: -1.6 },
];

const at = (id: NodeId, tile = 0): [number, number] => {
  const n = NODES.find((x) => x.id === id)!;
  return [tile * TILE + n.x, n.y];
};

/** How they are tied. `next` means b is in the following tile. Labels only where there is room. */
const EDGES: { a: NodeId; b: NodeId; kind: EdgeKind; label?: string; next?: true }[] = [
  { a: 'arendt', b: 'note', kind: 'cite', label: '[@arendt1958, p. 7]' },
  { a: 'interview', b: 'note', kind: 'highlight' },
  { a: 'fieldnotes', b: 'note', kind: 'highlight' },
  { a: 'interview', b: 'matrix', kind: 'highlight' },
  { a: 'fieldnotes', b: 'chapter', kind: 'highlight' },
  { a: 'geertz', b: 'chapter', kind: 'cite', label: '[@geertz1973]' },
  { a: 'bourdieu', b: 'chapter', kind: 'cite' },
  { a: 'chapter', b: 'matrix', kind: 'link' },
  { a: 'federici', b: 'chapter', kind: 'cite', label: '[@federici2004]' },
  { a: 'chapter', b: 'gift', kind: 'link' },
  { a: 'archive', b: 'gift', kind: 'highlight' },
  { a: 'mauss', b: 'gift', kind: 'cite', label: '[@mauss1925, p. 81]' },
  { a: 'web', b: 'gift', kind: 'highlight' },
  { a: 'photo', b: 'web', kind: 'tag', label: 'tagPot' },
  { a: 'interviewL', b: 'gift', kind: 'tag', label: 'tagGift' },
  { a: 'gift', b: 'note', kind: 'link', next: true },
  { a: 'interviewL', b: 'note', kind: 'highlight', next: true },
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
          <span
            key={n.id}
            className="absolute"
            style={{ left: em(x), top: em(y), width: em(CARD), transform: `translate(-50%, -50%) rotate(${n.tilt}deg)` }}
          >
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
