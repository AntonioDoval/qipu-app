'use client';

// The five highlight colors (keys 1–5) and their optional names, from the user's profile.
// Annotations store the slot (1–5), not the color, so changing a color recolors them all.

import { useCallback, useEffect, useState } from 'react';
import { getData, type PaletteSlot } from '@/data';
import { HIGHLIGHT_DEFAULTS } from '@/lib/tokens';

/** Okabe–Ito: told apart by most people with color blindness (same default as the database). */
export const DEFAULT_PALETTE: PaletteSlot[] = HIGHLIGHT_DEFAULTS.map((color) => ({ color, name: null }));

export function usePalette(): { palette: PaletteSlot[]; save: (p: PaletteSlot[]) => Promise<void> } {
  const [palette, setPalette] = useState<PaletteSlot[]>(DEFAULT_PALETTE);
  useEffect(() => {
    let alive = true;
    getData()
      .getProfile()
      .then((p) => alive && p.palette.length === 5 && setPalette(p.palette))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);
  const save = useCallback(async (next: PaletteSlot[]) => {
    await getData().updatePalette(next);
    setPalette(next);
  }, []);
  return { palette, save };
}
