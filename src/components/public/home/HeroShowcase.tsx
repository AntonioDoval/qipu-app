'use client';

// The homepage's main picture (decided 2026-12-16): a tilted, shiny window that goes through Qipu's
// main screens on its own, in a loop (library → reading → notes → matrices → your files), each
// playing its little demo, over a soft glow in the kinds' colours, with the screen's name below.
// It is the only moving demo on the page; the ones further down stay still (decided 2026-12-16).
// Without motion (system setting) it does not turn, float or shine: it shows the library.

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { DEMO_COMPONENTS, DEMOS } from './Demos';

/** How long each screen stays, in ms. The demos inside run a 6 s loop to match (--qh-dur). */
const STEP_MS = 6000;

export function HeroShowcase() {
  const t = useTranslations('home');
  const [index, setIndex] = useState(0);
  const [still, setStill] = useState(false); // the system asks for less motion

  useEffect(() => {
    const q = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setStill(q.matches);
    sync();
    q.addEventListener('change', sync);
    return () => q.removeEventListener('change', sync);
  }, []);

  useEffect(() => {
    if (still) return;
    const id = window.setTimeout(() => setIndex((i) => (i + 1) % DEMOS.length), STEP_MS);
    return () => window.clearTimeout(id);
  }, [still, index]);

  const key = DEMOS[index];
  const Demo = DEMO_COMPONENTS[key];

  return (
    <div className="qh-hero relative" style={{ '--qh-dur': `${STEP_MS / 1000}s` } as React.CSSProperties}>
      {/* the glow behind, in the colours of the three kinds of item */}
      <div aria-hidden="true" className="pointer-events-none absolute -inset-6 sm:-inset-10">
        <span className="qh-glow absolute left-[2%] top-[4%] h-2/3 w-1/2 rounded-full bg-kind-bibliography/45 blur-3xl" />
        <span className="qh-glow qh-glow-2 absolute bottom-[6%] right-[0%] h-2/3 w-1/2 rounded-full bg-kind-note/35 blur-3xl" />
        <span className="qh-glow qh-glow-3 absolute bottom-[14%] left-[20%] h-1/2 w-1/2 rounded-full bg-kind-source/35 blur-3xl" />
      </div>

      <div className="qh-float relative">
        <div data-theme="light" className="qh-tilt relative">
          <div key={index} className="qh-scene">
            <Demo />
          </div>
          {/* glass: a gloss on the upper left, a bright edge, and a shine that sweeps across */}
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden rounded-xl ring-1 ring-inset ring-surface/60">
            <span className="absolute inset-0 bg-gradient-to-br from-surface/35 via-transparent via-40% to-transparent" />
            <span className="qh-shine absolute -inset-y-4 -left-1/2 w-2/5 bg-gradient-to-r from-transparent via-surface/90 to-transparent" />
          </div>
        </div>
      </div>

      {/* which screen this is: its name and five dots (not buttons: it turns on its own) */}
      <div aria-hidden="true" className="relative mt-8 flex flex-col items-center gap-2.5">
        <span key={key} className="qh-caption font-mono text-[11px] uppercase tracking-wider text-sage">
          {t(`show.${key}Eyebrow`)}
        </span>
        <span className="flex items-center gap-1.5">
          {DEMOS.map((d, i) => (
            <span key={d} className={`h-1.5 rounded-full transition-all duration-500 ${i === index ? 'w-5 bg-ink' : 'w-1.5 bg-dust'}`} />
          ))}
        </span>
      </div>
    </div>
  );
}
