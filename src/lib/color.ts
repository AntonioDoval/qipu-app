// Small color helpers (colors themselves come from tokens.ts).

import { C } from './tokens';

/** Relative luminance of a #RRGGBB color (0 = black, 1 = white), per WCAG. */
export function luminance(hex: string): number {
  const m = hex.match(/^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i);
  if (!m) return 1;
  const [r, g, b] = m.slice(1).map((h) => {
    const c = parseInt(h, 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

const contrast = (a: number, b: number) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);

/** WCAG contrast ratio between two colors (1–21). */
export const contrastRatio = (a: string, b: string) => contrast(luminance(a), luminance(b));

/** Black (ink) or white text on this background, whichever has more contrast. */
export function readableOn(background: string): string {
  const l = luminance(background);
  return contrast(l, luminance(C.ink)) >= contrast(l, luminance(C.surface)) ? C.ink : C.surface;
}
