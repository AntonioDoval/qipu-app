'use client';

// A drawn khipu for the homepage's process section: a main cord with pendant cords hanging from
// it, each with clusters of knots, as khipus record numbers. Every cord has its own colour, from
// the tag colours (decided 2026-12-16). The drawing itself is decorative; `labels` hang a word (the steps
// of the process) under every other cord, as an ordered list. The first time it comes on screen
// it ties itself (globals.css, .qh-draw / .qh-knot / .qh-sway): the heading fades in, the main
// cord draws, each cord drops, its knots pop on, it sways as it settles, and its word fades in.
// Without motion (system setting) it is simply there.

import { TAG_COLORS } from '@/lib/tokens';
import { useInView } from './useInView';

/** A cord's colour: one of the tag colours (TAG_COLORS in tokens.ts), not the kinds' colours. */
const tagHex = (key: (typeof TAG_COLORS)[number]['key']) => TAG_COLORS.find((c) => c.key === key)!.hex;

const CORDS: { color: string; length: number; knots: number[] }[] = [
  // knots: how many knots at each of three levels (hundreds, tens, units), 0 = none
  { color: tagHex('terracotta'), length: 210, knots: [1, 3, 4] },
  { color: tagHex('teal'), length: 240, knots: [2, 0, 5] },
  { color: tagHex('mustard'), length: 190, knots: [0, 4, 2] },
  { color: tagHex('plum'), length: 250, knots: [1, 1, 3] },
  { color: tagHex('sky'), length: 220, knots: [3, 2, 0] },
  { color: tagHex('rose'), length: 200, knots: [0, 5, 1] },
  { color: tagHex('moss'), length: 235, knots: [2, 2, 4] },
  { color: tagHex('navy'), length: 185, knots: [1, 0, 2] },
  { color: tagHex('lavender'), length: 245, knots: [0, 3, 3] },
  { color: tagHex('mint'), length: 205, knots: [1, 4, 0] },
];

const TOP = 34;

/** The cord's curve (a cubic Bézier from its top to its end): its x at height y, so knots sit on it. */
function cordPoints(x: number, length: number) {
  return [
    [x, TOP - 4],
    [x + 5, TOP + length * 0.35],
    [x - 5, TOP + length * 0.7],
    [x + 1, TOP + length],
  ];
}
function xOnCord(x: number, length: number, y: number) {
  const [p0, p1, p2, p3] = cordPoints(x, length);
  const at = (t: number, i: 0 | 1) => (1 - t) ** 3 * p0[i] + 3 * (1 - t) ** 2 * t * p1[i] + 3 * (1 - t) * t ** 2 * p2[i] + t ** 3 * p3[i];
  let lo = 0;
  let hi = 1;
  for (let n = 0; n < 24; n++) {
    const mid = (lo + hi) / 2;
    if (at(mid, 1) < y) lo = mid;
    else hi = mid;
  }
  return Math.round(at((lo + hi) / 2, 0) * 10) / 10; // rounded: the server and the browser agree
}
const LEVELS = [78, 132, 186];
const WIDTH = 440;
const HEIGHT = 300;
const cordX = (i: number) => 34 + i * 41;
/** The cords that carry a label: every other one, starting with the first. */
const LABELLED = [0, 2, 4, 6, 8];

/** When each part ties itself, in seconds after the khipu comes on screen (see globals.css). */
const MAIN_S = 0.9; // the main cord draws from left to right
const CORD_START = (i: number) => 0.55 + i * 0.14; // then each pendant cord drops, one after another
const CORD_S = 1.0;
const s = (n: number) => `${Math.round(n * 100) / 100}s`;

export function Khipu({ labels, heading, className = '' }: { labels?: string[]; heading?: React.ReactNode; className?: string }) {
  const [ref, inView] = useInView<HTMLDivElement>(true);
  return (
    <div ref={ref} data-inview={inView ? '' : undefined} className={`qh-khipu ${className}`}>
      {heading && <div className="qh-fade">{heading}</div>}
      <div className={`relative ${labels ? 'pb-16' : ''} ${heading ? 'mt-8' : ''}`}>
        <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} className="block w-full" aria-hidden="true" focusable="false">
          {/* the main cord, with its loose end */}
          <path
            d="M8 36 C 110 24, 330 24, 432 36"
            pathLength={1}
            className="qh-draw fill-none stroke-ink/70"
            strokeWidth="3.2"
            strokeLinecap="round"
            style={{ animationDuration: s(MAIN_S) }}
          />
          <path
            d="M432 36 C 438 44, 436 58, 428 64"
            pathLength={1}
            className="qh-draw fill-none stroke-ink/70"
            strokeWidth="2.4"
            strokeLinecap="round"
            style={{ animationDuration: s(0.3), animationDelay: s(MAIN_S - 0.1) }}
          />
          {CORDS.map((c, i) => {
            const x = cordX(i);
            const pts = cordPoints(x, c.length);
            const start = CORD_START(i);
            const knots = c.knots.flatMap((count, level) =>
              Array.from({ length: count }, (_, k) => ({
                level,
                k,
                y: Math.round((LEVELS[level] + k * 7.5 - (count - 1) * 3.75) * 10) / 10,
              })),
            );
            // a knot ties just after its cord has dropped past it; the cord sways once they are all tied
            const knotAt = (y: number, k: number) => start + ((y - TOP) / c.length) * CORD_S + 0.12 + k * 0.07;
            const lastKnot = Math.max(start + CORD_S, ...knots.map((kn) => knotAt(kn.y, kn.k)));
            return (
              <g
                key={i}
                className="qh-sway"
                style={{ stroke: c.color, fill: c.color, transformOrigin: `${x}px ${TOP - 4}px`, animationDelay: s(lastKnot + 0.2) }}
              >
                <path
                  d={`M${pts[0].join(' ')} C ${pts[1].join(' ')}, ${pts[2].join(' ')}, ${pts[3].join(' ')}`}
                  pathLength={1}
                  className="qh-draw fill-none"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  style={{ animationDuration: s(CORD_S), animationDelay: s(start) }}
                />
                {knots.map((kn) => (
                  <ellipse
                    key={`${kn.level}-${kn.k}`}
                    className="qh-knot stroke-none"
                    style={{ animationDelay: s(knotAt(kn.y, kn.k)) }}
                    cx={xOnCord(x, c.length, kn.y)}
                    cy={kn.y}
                    rx="4.4"
                    ry="3.3"
                  />
                ))}
              </g>
            );
          })}
        </svg>
        {labels && (
          <ol className="absolute inset-x-0 top-0 aspect-[440/300]">
            {labels.map((label, k) => {
              const i = LABELLED[k];
              return (
                <li
                  key={label}
                  className="absolute -translate-x-1/2 whitespace-nowrap pt-2 text-center"
                  style={{ left: `${(cordX(i) / WIDTH) * 100}%`, top: `${((TOP + CORDS[i].length) / HEIGHT) * 100}%` }}
                >
                  {/* each word fades in when its cord reaches it */}
                  <span className="qh-rise flex flex-col items-center" style={{ animationDelay: s(CORD_START(i) + CORD_S * 0.85) }}>
                    <span className="font-mono text-[10px] text-stone sm:text-[11px]">{String(k + 1).padStart(2, '0')}</span>
                    <span className="font-display text-[14px] font-medium leading-tight sm:text-[20px] md:text-[24px]">{label}</span>
                  </span>
                </li>
              );
            })}
          </ol>
        )}
      </div>
    </div>
  );
}
