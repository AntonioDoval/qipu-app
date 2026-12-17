'use client';

// The homepage's process, told while scrolling (2026-12-17; it replaces the khipu drawing and the
// five separate showcases). At the far left of the page hangs a khipu turned on its side: a wiggly,
// twisted main rope with many cords hanging from it to the right, curving as they hang, each in its
// own colour (tag colours, never the kinds' colours, and natural cotton tones), of different
// lengths, some with knots. They stop well short of the text; only each step's cord reaches the
// step's name, with as many knots as the step's number. The khipu is drawn pale; as the page
// scrolls, the rope is dyed down to the middle of the screen and every cord it passes draws itself
// in its colour, its knots popping on. The step in the middle is the current one (the others dim),
// and on the right a still picture of that part of Qipu stays in place and changes with the step
// (from md up). On phones each picture sits under its step. Nothing moves on its own.
//
// The khipu is drawn to the list's measured size and place, so it only appears once the page is in
// the browser (it is decorative).

import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { TAG_COLORS } from '@/lib/tokens';
import { DEMO_COMPONENTS, type DemoKey } from './Demos';

const tagHex = (key: (typeof TAG_COLORS)[number]['key']) => TAG_COLORS.find((c) => c.key === key)!.hex;

/** The steps, each with the picture that shows it and the colour of its cord. */
const STEPS: { key: 'save' | 'read' | 'analyse' | 'write' | 'keep'; demo: DemoKey; color: string }[] = [
  { key: 'save', demo: 'library', color: tagHex('terracotta') },
  { key: 'read', demo: 'reading', color: tagHex('teal') },
  { key: 'analyse', demo: 'matrix', color: tagHex('mustard') },
  { key: 'write', demo: 'notes', color: tagHex('plum') },
  { key: 'keep', demo: 'files', color: tagHex('navy') },
];

/** The other cords' colours: tag colours, and the cotton and wool tones of real khipus. */
const COLORS = (
  [
    'terracotta',
    'teal',
    'mustard',
    'plum',
    'sky',
    'rose',
    'moss',
    'navy',
    'lavender',
    'mint',
    'sand',
    'graphite',
    'sand',
    'graphite',
  ] as const
).map(tagHex);

/** The same "random" numbers on the server and in every browser. */
function seeded(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const r1 = (n: number) => Math.round(n * 10) / 10;
/** Where the main rope is at height y: it wanders from side to side. */
const ropeX = (y: number) => r1(22 + 9 * Math.sin(y / 110) + 4 * Math.sin(y / 37 + 1.3));

type Cord = { y: number; d: string; color: string; width: number; knots: { x: number; y: number }[]; step?: number };

/** How a cord waves as it hangs: how far it swings, how many times, and where the swing starts. */
type Wave = { amp: number; waves: number; phase: number };

/**
 * A cord leaving the rope at height y, hanging `length` to the right with a sag and a wave, and its
 * knots at the given fractions. Drawn through points on that line, joined by smooth curves.
 */
function cord(y: number, length: number, sag: number, wave: Wave, at: number[]): Pick<Cord, 'd' | 'knots'> {
  const x0 = ropeX(y);
  // The wave grows from nothing at the rope, so every cord leaves the rope cleanly.
  const point = (t: number) => ({
    x: r1(x0 + length * t),
    y: r1(y + sag * t ** 1.6 + wave.amp * Math.sqrt(t) * Math.sin(Math.PI * wave.waves * t + wave.phase)),
  });
  const n = 10;
  const pts = Array.from({ length: n + 1 }, (_, k) => point(k / n));
  // Catmull-Rom through the points, as cubic Béziers.
  let d = `M${pts[0].x} ${pts[0].y}`;
  for (let k = 0; k < n; k++) {
    const p0 = pts[Math.max(0, k - 1)];
    const p1 = pts[k];
    const p2 = pts[k + 1];
    const p3 = pts[Math.min(n, k + 2)];
    d += ` C${r1(p1.x + (p2.x - p0.x) / 6)} ${r1(p1.y + (p2.y - p0.y) / 6)} ${r1(p2.x - (p3.x - p1.x) / 6)} ${r1(p2.y - (p3.y - p1.y) / 6)} ${p2.x} ${p2.y}`;
  }
  return { d, knots: at.map(point) };
}

/** The whole khipu for a list `height` tall, whose text starts `gutter` from the page's edge, with the steps' names at `marks`. */
function makeKhipu(height: number, gutter: number, marks: number[]): { rope: string; cords: Cord[] } {
  const rand = seeded(7);
  const rope: string[] = [];
  for (let y = 0; y <= height; y += 6) rope.push(`${ropeX(y)} ${y}`);
  const cords: Cord[] = [];
  // The other cords stop well short of the text.
  const room = gutter - 22 - Math.max(40, gutter * 0.3);
  for (let y = 14; y < height - 6; y += 11 + rand() * 9) {
    if (marks.some((m) => Math.abs(m - y) < 16) || rand() < 0.12) continue;
    const length = room * (0.35 + rand() * 0.65);
    const knots = Math.floor(rand() * 4);
    const start = 0.4 + rand() * 0.2;
    cords.push({
      y,
      ...cord(
        y,
        length,
        4 + rand() * 14,
        { amp: (1 + rand() * 2.5) * Math.min(1, length / 80), waves: 1.3 + rand() * 0.8, phase: rand() * Math.PI * 2 },
        Array.from({ length: knots }, (_, k) => Math.min(0.95, start + k * 0.1)),
      ),
      color: COLORS[Math.floor(rand() * COLORS.length)],
      width: r1(1.6 + rand() * 1.2),
    });
  }
  marks.forEach((m, i) => {
    const length = gutter - ropeX(m) - 16;
    cords.push({
      y: m,
      ...cord(
        m,
        length,
        4,
        { amp: 2.5, waves: 2, phase: 0 },
        Array.from({ length: i + 1 }, (_, k) => 0.8 - (i - k) * (7 / length)),
      ),
      color: STEPS[i].color,
      width: 3.4,
      step: i,
    });
  });
  return { rope: `M${rope.join(' L')}`, cords };
}

/** The khipu: the rope, dyed down to `reach`, and the cords above `reach`, drawn in their colours. */
function Khipu({
  height,
  offset,
  gutter,
  marks,
  reach,
}: {
  height: number;
  offset: number;
  gutter: number;
  marks: number[];
  reach: number;
}) {
  const { rope, cords } = useMemo(() => makeKhipu(height, gutter, marks), [height, gutter, marks]);
  return (
    <svg
      aria-hidden="true"
      width={gutter}
      height={height}
      viewBox={`0 0 ${gutter} ${height}`}
      className="absolute top-0 overflow-visible"
      style={{ left: -offset }}
    >
      {cords.map((c, i) => (
        <path key={`g${i}`} d={c.d} fill="none" strokeWidth={c.width} strokeLinecap="round" className="stroke-dust/45" />
      ))}
      {cords.map((c, i) => {
        const on = c.y < reach;
        return (
          <g key={i}>
            <path
              d={c.d}
              pathLength={1}
              fill="none"
              stroke={c.color}
              strokeWidth={c.width}
              strokeLinecap="round"
              className="transition-[stroke-dashoffset] duration-700 ease-out motion-reduce:transition-none"
              style={{ strokeDasharray: 1, strokeDashoffset: on ? 0 : 1 }}
            />
            {c.knots.map((k, j) => (
              <ellipse
                key={j}
                cx={k.x}
                cy={k.y}
                rx={c.step === undefined ? 3.2 : 4.8}
                ry={c.step === undefined ? 2.2 : 3.2}
                fill={c.color}
                className="transition-[transform,opacity] duration-500 [transform-box:fill-box] [transform-origin:center] motion-reduce:transition-none"
                style={{
                  transform: `rotate(70deg) scale(${on ? 1 : 0})`,
                  opacity: on ? 1 : 0,
                  transitionTimingFunction: 'cubic-bezier(0.2, 0.9, 0.3, 1.5)',
                  transitionDelay: on ? `${0.35 + j * 0.07}s` : '0s',
                }}
              />
            ))}
          </g>
        );
      })}
      {/* The rope, over the cords' ends: pale, then dyed as far as the reader has come, with a twist drawn over it. */}
      <path d={rope} fill="none" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" className="stroke-dust" />
      <path
        d={rope}
        pathLength={1}
        fill="none"
        strokeWidth="6"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="stroke-ink/75"
        style={{ strokeDasharray: 1, strokeDashoffset: 1 - Math.min(1, Math.max(0, reach / height)) }}
      />
      <path d={rope} fill="none" strokeWidth="6" strokeDasharray="3 4" className="stroke-paper/25" />
    </svg>
  );
}

type Size = { height: number; offset: number; gutter: number; marks: number[] };

export function ProcessStory() {
  const t = useTranslations('home');
  const [active, setActive] = useState(0);
  const [size, setSize] = useState<Size | null>(null);
  const [reach, setReach] = useState(0);
  const steps = useRef<(HTMLLIElement | null)[]>([]);
  const heads = useRef<(HTMLDivElement | null)[]>([]);
  const list = useRef<HTMLOListElement>(null);

  useEffect(() => {
    const l = list.current;
    if (!l) return;
    // The step whose block crosses the middle of the screen is the current one.
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) if (e.isIntersecting) setActive(Number((e.target as HTMLElement).dataset.step));
      },
      { rootMargin: '-45% 0px -45% 0px' },
    );
    steps.current.forEach((el) => el && io.observe(el));
    // The khipu is drawn from the page's left edge to the steps' names, as tall as the list.
    const measure = () => {
      const box = l.getBoundingClientRect();
      const offset = Math.round(box.left);
      const marks = heads.current.map((h) => (h ? Math.round(h.getBoundingClientRect().top - box.top + 7) : 0));
      const first = heads.current[0];
      const gutter = offset + (first ? Math.round(first.getBoundingClientRect().left - box.left) : 140);
      const height = Math.round(box.height);
      setSize((s) =>
        s && s.height === height && s.offset === offset && s.gutter === gutter && s.marks.join() === marks.join()
          ? s
          : { height, offset, gutter, marks },
      );
    };
    const ro = new ResizeObserver(measure);
    ro.observe(l);
    // How far down the list the middle of the screen is (in steps of 8 px, to redraw less often).
    let frame = 0;
    const update = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => setReach(Math.round((window.innerHeight / 2 - l.getBoundingClientRect().top) / 8) * 8));
    };
    const resize = () => {
      measure();
      update();
    };
    update();
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', resize);
    return () => {
      io.disconnect();
      ro.disconnect();
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', update);
      window.removeEventListener('resize', resize);
    };
  }, []);

  return (
    <div className="mt-10 grid grid-cols-[minmax(0,1fr)] gap-10 md:mt-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] md:gap-10">
      <ol ref={list} className="relative">
        {size && <Khipu {...size} reach={reach} />}
        {STEPS.map((s, i) => {
          const Demo = DEMO_COMPONENTS[s.demo];
          return (
            <li
              key={s.key}
              data-step={i}
              ref={(el) => {
                steps.current[i] = el;
              }}
              className="relative py-10 pl-[84px] md:flex md:min-h-[72vh] md:flex-col md:justify-center md:py-0 md:pl-[140px] xl:pl-[80px]"
            >
              <div
                ref={(el) => {
                  heads.current[i] = el;
                }}
                className={`flex max-w-[520px] flex-col gap-3 transition-opacity duration-300 lg:gap-4 ${i === active ? '' : 'md:opacity-40'}`}
              >
                <p className="font-mono text-[11px] uppercase tracking-wider text-stone lg:text-[12.5px]">
                  {String(i + 1).padStart(2, '0')} · {t(`steps.${s.key}`)}
                </p>
                <h3 className="font-display text-[28px] font-medium leading-tight tracking-tight md:text-[34px] lg:text-[42px]">
                  {t(`show.${s.demo}Title`)}
                </h3>
                <p className="text-[15.5px] leading-relaxed text-sage lg:text-[18px]">{t(`show.${s.demo}Text`)}</p>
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
