'use client';

// The five highlight colors (keys 1–5) and their optional names, from the user's profile.
// Annotations store the slot (1–5), not the color, so changing a color recolors them all.

import { useCallback, useEffect, useState } from 'react';
import { getData, type PaletteSlot } from '@/data';
import { onLibraryChanged } from '@/lib/libraryChanged';
import { HIGHLIGHT_DEFAULTS } from '@/lib/tokens';

/** Okabe–Ito: told apart by most people with color blindness (same default as the database). */
export const DEFAULT_PALETTE: PaletteSlot[] = HIGHLIGHT_DEFAULTS.map((color) => ({ color, name: null }));

export function usePalette(): { palette: PaletteSlot[]; save: (p: PaletteSlot[]) => Promise<void> } {
  const [palette, setPalette] = useState<PaletteSlot[]>(DEFAULT_PALETTE);
  useEffect(() => {
    let alive = true;
    const load = () =>
      void getData()
        .getProfile()
        .then((p) => {
          if (!alive || p.palette.length !== 5) return;
          // The same colors keep the same list, so nothing is drawn again.
          setPalette((was) => (JSON.stringify(was) === JSON.stringify(p.palette) ? was : p.palette));
        })
        .catch(() => undefined);
    load();
    const stop = onLibraryChanged(load);
    return () => {
      alive = false;
      stop();
    };
  }, []);
  const save = useCallback(async (next: PaletteSlot[]) => {
    await getData().updatePalette(next);
    setPalette(next);
  }, []);
  return { palette, save };
}
