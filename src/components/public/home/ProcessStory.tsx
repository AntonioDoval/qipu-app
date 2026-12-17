'use client';

// The homepage's process, told while scrolling (2026-12-17; it replaces the khipu drawing and the
// five separate showcases). A long twisted thread runs down the left, like a khipu's main cord; each
// step of the work hangs from it a bundle of coloured cords (tag colours, never the kinds' colours),
// one reaching the step's name with as many knots as its number, the way khipus record numbers. As the page scrolls, the thread fills in up to the step in
// the middle of the screen, that step's cord takes its colour and its knots appear, and on the
// right a still picture of that part of Qipu stays in place and changes with the step (from md up).
// On phones each picture sits under its step. Nothing moves on its own.

import { useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { cssVar, TAG_COLORS } from '@/lib/tokens';
import { DEMO_COMPONENTS, type DemoKey } from './Demos';

const tagHex = (key: (typeof TAG_COLORS)[number]['key']) => TAG_COLORS.find((c) => c.key === key)!.hex;

/** The steps, each with the picture that shows it. */
const STEPS: { key: 'save' | 'read' | 'analyse' | 'write' | 'keep'; demo: DemoKey }[] = [
  { key: 'save', demo: 'library' },
  { key: 'read', demo: 'reading' },
  { key: 'analyse', demo: 'matrix' },
  { key: 'write', demo: 'notes' },
  { key: 'keep', demo: 'files' },
];

/** Cord colours, in turn: the tag colours, never the kinds' colours. */
const COLORS = (['terracotta', 'teal', 'mustard', 'plum', 'sky', 'rose', 'moss', 'navy', 'lavender', 'mint'] as const).map(tagHex);

type Pt = [number, number];
/** A point on a cubic Bézier, rounded so the server and the browser draw the same numbers. */
function bezier([p0, p1, p2, p3]: Pt[], t: number): Pt {
  const u = 1 - t;
  const f = (i: 0 | 1) => Math.round((u ** 3 * p0[i] + 3 * u * u * t * p1[i] + 3 * u * t * t * p2[i] + t ** 3 * p3[i]) * 10) / 10;
  return [f(0), f(1)];
}

/**
 * A step's bundle of cords, hanging from the thread at (0, 0): one cord reaches the step's name and
 * carries as many knots as the step's number; two shorter ones hang down beside it, with a knot or
 * two, as on a khipu. Pale until the step is reached, then each cord draws in its colour and its
 * knots pop on.
 */
function Bundle({ step, on }: { step: number; on: boolean }) {
  const cords: { pts: Pt[]; color: string; knots: number[] }[] = [
    {
      pts: [
        [0, 0],
        [34, 0],
        [62, 15],
        [104, 9],
      ],
      color: COLORS[step % COLORS.length],
      knots: Array.from({ length: step + 1 }, (_, k) => 0.5 + k * 0.085),
    },
    {
      pts: [
        [0, 2],
        [16, 10],
        [26, 42],
        [34, 84],
      ],
      color: COLORS[(step + 3) % COLORS.length],
      knots: step % 2 ? [0.62] : [0.55, 0.8],
    },
    {
      pts: [
        [0, 3],
        [7, 16],
        [11, 58],
        [10, 112],
      ],
      color: COLORS[(step + 6) % COLORS.length],
      knots: step % 2 ? [0.5, 0.66, 0.9] : [0.72],
    },
  ];
  return (
    <svg viewBox="0 0 110 120" aria-hidden="true" className="absolute left-0 top-0 h-auto w-[56px] overflow-visible md:w-[110px]">
      {cords.map(({ pts, color, knots }, c) => {
        const d = `M${pts[0]} C${pts[1]} ${pts[2]} ${pts[3]}`;
        const delay = c * 0.15;
        return (
          <g key={c}>
            <path d={d} fill="none" strokeWidth={c ? 2.4 : 3.2} strokeLinecap="round" className="stroke-dust/70" />
            <path
              d={d}
              pathLength={1}
              fill="none"
              stroke={color}
              strokeWidth={c ? 2.4 : 3.2}
              strokeLinecap="round"
              className="transition-[stroke-dashoffset] duration-700 ease-out motion-reduce:transition-none"
              style={{ strokeDasharray: 1, strokeDashoffset: on ? 0 : 1, transitionDelay: on ? `${delay}s` : '0s' }}
            />
            {knots.map((t, k) => {
              const [x, y] = bezier(pts, t);
              return (
                <ellipse
                  key={k}
                  cx={x}
                  cy={y}
                  rx={c ? 4.2 : 4.8}
                  ry={c ? 2.8 : 3.2}
                  fill={color}
                  className="transition-[transform,opacity] duration-500 [transform-box:fill-box] [transform-origin:center] motion-reduce:transition-none"
                  style={{
                    transform: `rotate(${c ? 70 : 25}deg) scale(${on ? 1 : 0})`,
                    opacity: on ? 1 : 0,
                    transitionTimingFunction: 'cubic-bezier(0.2, 0.9, 0.3, 1.5)',
                    transitionDelay: on ? `${delay + 0.45 + k * 0.08}s` : '0s',
                  }}
                />
              );
            })}
          </g>
        );
      })}
    </svg>
  );
}

/** The thread's look: a twisted cord, in `token`'s colour. */
const plied = (token: 'ink' | 'dust') => ({
  background: `repeating-linear-gradient(-40deg, var(${cssVar(token)}) 0 5px, color-mix(in srgb, var(${cssVar(token)}) 70%, transparent) 5px 9px)`,
});

export function ProcessStory() {
  const t = useTranslations('home');
  const [active, setActive] = useState(0);
  const steps = useRef<(HTMLLIElement | null)[]>([]);
  const list = useRef<HTMLOListElement>(null);
  const fill = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    // The step whose block crosses the middle of the screen is the current one.
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) if (e.isIntersecting) setActive(Number((e.target as HTMLElement).dataset.step));
      },
      { rootMargin: '-45% 0px -45% 0px' },
    );
    steps.current.forEach((el) => el && io.observe(el));
    // The thread fills in down to the middle of the screen.
    let frame = 0;
    const update = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const l = list.current;
        const f = fill.current;
        if (!l || !f) return;
        const r = l.getBoundingClientRect();
        f.style.transform = `scaleY(${Math.min(1, Math.max(0, (window.innerHeight / 2 - r.top) / r.height))})`;
      });
    };
    update();
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    return () => {
      io.disconnect();
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
    };
  }, []);

  return (
    <div className="mt-10 grid grid-cols-[minmax(0,1fr)] gap-10 md:mt-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] md:gap-10">
      <ol ref={list} className="relative">
        {/* The thread: a pale cord, and over it the part already followed. */}
        <span aria-hidden="true" className="absolute bottom-0 left-[8px] top-0 w-[5px] rounded-full opacity-60" style={plied('dust')} />
        <span
          ref={fill}
          aria-hidden="true"
          className="absolute bottom-0 left-[8px] top-0 w-[5px] origin-top rounded-full opacity-80"
          style={{ ...plied('ink'), transform: 'scaleY(0)' }}
        />
        {STEPS.map((s, i) => {
          const Demo = DEMO_COMPONENTS[s.demo];
          const on = i <= active;
          return (
            <li
              key={s.key}
              data-step={i}
              ref={(el) => {
                steps.current[i] = el;
              }}
              className="relative py-10 pl-[72px] md:flex md:min-h-[72vh] md:flex-col md:justify-center md:py-0 md:pl-[136px]"
            >
              <div className="relative">
                <span className="absolute -left-[61.5px] top-[7px] md:-left-[125.5px]">
                  <Bundle step={i} on={on} />
                </span>
                <div className={`flex flex-col gap-3 transition-opacity duration-300 ${i === active ? '' : 'md:opacity-40'}`}>
                  <p className="font-mono text-[11px] uppercase tracking-wider text-stone">
                    {String(i + 1).padStart(2, '0')} · {t(`steps.${s.key}`)}
                  </p>
                  <h3 className="font-display text-[28px] font-medium leading-tight tracking-tight md:text-[34px]">
                    {t(`show.${s.demo}Title`)}
                  </h3>
                  <p className="text-[15.5px] leading-relaxed text-sage">{t(`show.${s.demo}Text`)}</p>
                </div>
              </div>
              <div className="mt-8 w-full max-w-[460px] md:hidden">
                <Demo />
              </div>
            </li>
          );
        })}
      </ol>

      {/* From md up: the picture of the current step, held in place while the steps scroll by. */}
      <div className="hidden md:block">
        <div className="sticky top-[14vh] flex h-[72vh] items-center">
          <div className="grid w-full">
            {STEPS.map((s, i) => {
              const Demo = DEMO_COMPONENTS[s.demo];
              return (
                <div
                  key={s.key}
                  aria-hidden={i !== active}
                  className={`col-start-1 row-start-1 mx-auto w-full max-w-[480px] transition duration-500 ease-out motion-reduce:transition-none ${
                    i === active ? 'translate-y-0 opacity-100' : 'pointer-events-none translate-y-4 opacity-0'
                  }`}
                >
                  <Demo />
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
