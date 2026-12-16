'use client';

import { useEffect, useRef, useState } from 'react';

/**
 * Whether an element is on screen, for the homepage's motion: demos move only while visible
 * (and stop when they leave); with `once`, it stays true after the first time (the khipu ties
 * its knots once).
 */
export function useInView<T extends Element>(once = false) {
  const ref = useRef<T>(null);
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) {
          setInView(true);
          if (once) io.disconnect();
        } else if (!once) setInView(false);
      },
      { threshold: 0.3 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [once]);
  return [ref, inView] as const;
}
