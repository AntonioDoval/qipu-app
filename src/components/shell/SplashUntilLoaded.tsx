'use client';

// Takes the opening page (Splash) away once the library has loaded, or could not. Only on opening,
// never after.

import { createContext, useContext, useEffect } from 'react';
import { useLibrary } from '@/components/library/LibraryProvider';

/** It covers the app at most this long: then the app's own "Loading…" shows, so nobody is stuck. */
const SPLASH_AT_MOST_MS = 10_000;

export const LiftSplash = createContext<() => void>(() => undefined);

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
