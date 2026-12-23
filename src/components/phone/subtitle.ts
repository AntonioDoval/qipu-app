'use client';

// The small second line of the phone's header, written by the open item: the page in the reader
// ("p. 81 of 527"), whether a note is saved.

import { useEffect, useSyncExternalStore } from 'react';

let current: string | null = null;
const listeners = new Set<() => void>();
const set = (next: string | null) => {
  if (next === current) return;
  current = next;
  listeners.forEach((l) => l());
};
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};

/** For the open item's screen: what the header says under its name. */
export function usePhoneSubtitle(text: string | null) {
  useEffect(() => set(text), [text]);
  useEffect(() => () => set(null), []);
}

export const useSubtitle = () => useSyncExternalStore(subscribe, () => current, () => null);
