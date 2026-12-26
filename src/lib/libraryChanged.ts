// The library changed by itself (what another device did has arrived): whoever shows something from
// it reads it again, in this tab and in the others.

import { useEffect, useRef } from 'react';

const listeners = new Set<() => void>();
let channel: BroadcastChannel | null = null;

const tell = () => [...listeners].forEach((f) => f());

export function announceLibraryChanged(): void {
  tell();
  channel?.postMessage('changed');
}

export function onLibraryChanged(listener: () => void): () => void {
  if (!channel && typeof BroadcastChannel !== 'undefined') {
    channel = new BroadcastChannel('qipu-library-changed');
    channel.onmessage = tell;
  }
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

// ── What is open and being written ───────────────────────────────────────────

export interface OpenView {
  /** Save what is typed, now. */
  save: () => Promise<void>;
  /** The library changed: show it as it is now, without losing what is typed. */
  refresh: () => Promise<void>;
}

const views = new Set<OpenView>();

/** A note, matrix or canvas on screen. */
export function useOpenView(view: OpenView): void {
  const latest = useRef(view);
  useEffect(() => {
    latest.current = view;
  });
  useEffect(() => {
    const mine: OpenView = { save: () => latest.current.save(), refresh: () => latest.current.refresh() };
    views.add(mine);
    return () => void views.delete(mine);
  }, []);
}

const all = async (what: keyof OpenView) => void (await Promise.allSettled([...views].map((v) => v[what]())));
export const saveOpenViews = () => all('save');
export const refreshOpenViews = () => all('refresh');

/** Wait (up to 5 seconds) for a save under way. */
export async function whenSaved(saving: { current: boolean }): Promise<void> {
  for (let i = 0; saving.current && i < 100; i++) await new Promise((r) => setTimeout(r, 50));
}
