'use client';

// The theme choice (Light · Dark · System) and the theme it gives right now.

import { useEffect, useRef } from 'react';
import { useMediaQuery, useStored } from '@/lib/useStored';
import { applyTheme, DARK_QUERY, DEFAULT_THEME, resolveTheme, THEME_KEY, THEMES, type ThemeChoice } from '@/lib/theme';

export function useThemeChoice(): [ThemeChoice, (choice: ThemeChoice) => void] {
  const [stored, setChoice] = useStored<ThemeChoice>(THEME_KEY, DEFAULT_THEME);
  return [THEMES.includes(stored) ? stored : DEFAULT_THEME, setChoice];
}

/**
 * Keeps <html data-theme> in step with the choice: when it changes here or in another tab, and,
 * with System, when the computer switches between light and dark. (The first theme is set by
 * THEME_SCRIPT before the page is painted.)
 */
export function ThemeSync() {
  const [choice] = useThemeChoice();
  const systemDark = useMediaQuery(DARK_QUERY);
  const first = useRef(true);

  useEffect(() => {
    // The first render shows the server's guess (nothing stored, light computer), not what this
    // browser has: THEME_SCRIPT already set the right theme, so leave it.
    if (first.current) {
      first.current = false;
      return;
    }
    applyTheme(resolveTheme(choice, systemDark));
  }, [choice, systemDark]);

  return null;
}
