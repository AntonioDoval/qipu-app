// Which Qipu color (slot 1–5) a highlight made in another app becomes. Asked on each import or
// upload (spec §6, "Highlights already in the PDF"): every color family of the PDFs goes to a slot,
// and the person chooses whether the highlights are shown in that Qipu color or in their own.

import type { AnnotationDraft, ColorSlot, PaletteSlot } from '@/data';
import { PDF_COLOR_FAMILIES } from '@/lib/tokens';
import type { FoundAnnotation } from '@/lib/pdf/pdfAnnotations';

export type ColorFamily = keyof typeof PDF_COLOR_FAMILIES;
export const COLOR_FAMILIES = Object.keys(PDF_COLOR_FAMILIES) as ColorFamily[];

export interface HighlightColorChoice {
  /** 'adjust': shown in the Qipu color · 'keep': shown in their own color (filed under the Qipu color). */
  mode: 'adjust' | 'keep';
  /** Each family's Qipu color; 'closest' = whichever of the five is nearest. */
  slots: Record<ColorFamily, ColorSlot | 'closest'>;
}

function rgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number];
}

function hsl(hex: string): { h: number; s: number; l: number } {
  const [r, g, b] = rgb(hex).map((v) => v / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  if (d === 0) return { h: 0, s: 0, l };
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { h: (h * 60 + 360) % 360, s, l };
}

/** A highlight with no color in the PDF is yellow (what PDF readers show). */
export function familyOf(hex: string | null): ColorFamily {
  if (!hex) return 'yellow';
  const { h, s, l } = hsl(hex);
  if (s < 0.2 || l < 0.15 || l > 0.95) return 'other';
  if (h < 15 || h >= 345) return 'red';
  if (h < 42) return 'orange';
  if (h < 70) return 'yellow';
  if (h < 170) return 'green';
  if (h < 250) return 'blue';
  if (h < 315) return 'purple';
  return 'pink';
}

/** The slot whose color is nearest (by hue for colorful ones, else by plain distance). */
export function closestSlot(hex: string, palette: PaletteSlot[]): ColorSlot {
  const a = hsl(hex);
  let best = 0;
  let bestScore = Infinity;
  palette.forEach((p, i) => {
    const b = hsl(p.color);
    const hue = Math.min(Math.abs(a.h - b.h), 360 - Math.abs(a.h - b.h)) / 180;
    const [r1, g1, b1] = rgb(hex);
    const [r2, g2, b2] = rgb(p.color);
    const plain = Math.hypot(r1 - r2, g1 - g2, b1 - b2) / 442;
    const score = a.s < 0.2 || b.s < 0.2 ? plain : hue * 0.8 + plain * 0.2;
    if (score < bestScore) {
      bestScore = score;
      best = i;
    }
  });
  return (best + 1) as ColorSlot;
}

/** The starting choice: each family goes to the nearest of the person's five colors; grey etc. to the closest. */
export function defaultChoice(palette: PaletteSlot[]): HighlightColorChoice {
  const slots = {} as HighlightColorChoice['slots'];
  for (const f of COLOR_FAMILIES) slots[f] = f === 'other' ? 'closest' : closestSlot(PDF_COLOR_FAMILIES[f], palette);
  return { mode: 'adjust', slots };
}

export function slotFor(hex: string | null, choice: HighlightColorChoice, palette: PaletteSlot[]): ColorSlot {
  const slot = choice.slots[familyOf(hex)];
  return slot === 'closest' ? closestSlot(hex ?? PDF_COLOR_FAMILIES.yellow, palette) : slot;
}

/** How many annotations of each family were found (to show only the families present). */
export function familyCounts(found: FoundAnnotation[]): Map<ColorFamily, { count: number; sample: string }> {
  const out = new Map<ColorFamily, { count: number; sample: string }>();
  for (const a of found) {
    const f = familyOf(a.color);
    const now = out.get(f);
    out.set(f, { count: (now?.count ?? 0) + 1, sample: now?.sample ?? a.color ?? PDF_COLOR_FAMILIES.yellow });
  }
  return out;
}

/**
 * The Qipu annotations to create from what was found in one item's PDF. Annotations Qipu itself wrote
 * (an "annotated" download) are left out while that Qipu annotation still exists.
 */
export function draftsFromPdf(
  itemId: string,
  found: FoundAnnotation[],
  choice: HighlightColorChoice,
  palette: PaletteSlot[],
  existingIds: ReadonlySet<string>,
): AnnotationDraft[] {
  return found
    .filter((a) => !(a.qipuId && existingIds.has(a.qipuId)))
    .map((a) => ({
      itemId,
      kind: a.kind,
      color: slotFor(a.color, choice, palette),
      page: a.page,
      position: a.rects ? { rects: a.rects } : a.box ? { box: a.box } : a.paths ? { paths: a.paths } : (a.comment ?? null),
      quote: a.quote ?? null,
      text: a.text,
      locator: a.locator,
      originalColor: choice.mode === 'keep' && a.color ? a.color : null,
      pdfRef: a.ref,
    }));
}

/** The color an annotation is drawn in: its original PDF color when kept, else its Qipu color. */
export function annotationColor(a: { color: ColorSlot; originalColor?: string | null }, colors: readonly string[]): string {
  return a.originalColor || colors[a.color - 1] || colors[0];
}
