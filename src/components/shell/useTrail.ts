'use client';

// The items opened one after another since the user last left the library (a note → the paper
// it cites → another note → a source), so the top bar's ← Back can return to the previous one.
// Going back (Qipu's button or the browser's) removes the last step; opening an item adds one;
// any other page (the library) clears the record. Kept for the browser tab (sessionStorage),
// so a reload does not lose it.

import { useCallback, useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { useNavigation } from '@/components/shell/NavigationProvider';
import { nextTrail } from '@/lib/trail';

const KEY = 'qipu.trail';
// The same record in memory, for browsers that refuse storage (it then lasts until a reload).
let kept: string[] = [];

function load(): string[] {
  try {
    const raw = sessionStorage.getItem(KEY);
    if (raw === null) return kept;
    const list: unknown = JSON.parse(raw);
    return Array.isArray(list) ? list.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return kept;
  }
}

function save(list: string[]) {
  kept = list;
  try {
    sessionStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    // Kept in memory only.
  }
}

/**
 * The open item's previous step, and a way to go there.
 * `exists` skips items that are gone (moved to the trash since).
 */
export function useTrail(openId: string | null, exists: (id: string) => boolean) {
  const nav = useNavigation();
  const pathname = usePathname();
  const [trail, setTrail] = useState<string[]>([]);
  // Set by the browser's back/forward and by ← Back, read when the next page shows.
  const stepBack = useRef(false);

  useEffect(() => {
    const onPop = () => (stepBack.current = true);
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  useEffect(() => {
    const next = nextTrail(load(), openId, stepBack.current);
    stepBack.current = false;
    save(next);
    setTrail(next);
  }, [pathname, openId]);

  const here = trail.lastIndexOf(openId ?? '');
  const previous = here > 0 ? [...trail.slice(0, here)].reverse().find(exists) ?? null : null;

  const back = useCallback(() => {
    if (!previous) return;
    stepBack.current = true;
    // Drop everything after the step we return to, so the next ← Back goes one further.
    const rest = trail.slice(0, trail.lastIndexOf(previous) + 1);
    save(rest);
    setTrail(rest);
    nav.go(`/item/${previous}`);
  }, [previous, trail, nav]);

  return { previous, back };
}
