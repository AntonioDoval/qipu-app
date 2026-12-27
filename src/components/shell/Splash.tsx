'use client';

// Qipu's name in the middle of an empty page while Qipu opens: from the first moment (it is in the
// page made in advance) until the library is on screen behind it. Only on opening, never after.

import { createContext, useContext, useEffect } from 'react';
import { useLibrary } from '@/components/library/LibraryProvider';

/** It covers the app at most this long: then the app's own "Loading…" shows, so nobody is stuck. */
export const SPLASH_AT_MOST_MS = 10_000;

export const LiftSplash = createContext<() => void>(() => undefined);

export function Splash() {
  return (
    <div data-splash className="fixed inset-0 z-[100] flex items-center justify-center bg-paper">
      <p className="font-display text-[52px] font-semibold tracking-tight text-ink motion-safe:animate-breathe">Qipu</p>
    </div>
  );
}

/** Inside the app: takes the splash away once the library has loaded, or could not. */
export function SplashUntilLoaded() {
  const lift = useContext(LiftSplash);
  const { status } = useLibrary();
  useEffect(() => {
    if (status !== 'loading') lift();
  }, [status, lift]);
  useEffect(() => {
    const late = setTimeout(lift, SPLASH_AT_MOST_MS);
    return () => clearTimeout(late);
  }, [lift]);
  return null;
}
