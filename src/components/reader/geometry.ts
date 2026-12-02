// Geometry of highlights. Positions are stored in PDF points (x right, y up, origin at the
// page's bottom-left), so they do not depend on zoom; on screen they become percentages of the page.

export type Rect = [number, number, number, number]; // x1, y1, x2, y2 (x1<x2, y1<y2)

export function normalize([a, b, c, d]: Rect): Rect {
  return [Math.min(a, c), Math.min(b, d), Math.max(a, c), Math.max(b, d)];
}

/**
 * Join the many small rectangles a text selection produces into one per line:
 * same line = they overlap vertically by more than half of the smaller height.
 */
export function mergeLines(rects: Rect[], gap = 6): Rect[] {
  const sorted = rects
    .map(normalize)
    .filter(([x1, y1, x2, y2]) => x2 - x1 > 0.5 && y2 - y1 > 0.5)
    // top to bottom (y up), then left to right
    .sort((a, b) => b[3] - a[3] || a[0] - b[0]);
  const lines: Rect[] = [];
  for (const r of sorted) {
    const line = lines.find((l) => {
      const overlap = Math.min(l[3], r[3]) - Math.max(l[1], r[1]);
      const minH = Math.min(l[3] - l[1], r[3] - r[1]);
      return overlap > minH / 2 && r[0] <= l[2] + gap && r[2] >= l[0] - gap;
    });
    if (line) {
      line[0] = Math.min(line[0], r[0]);
      line[1] = Math.min(line[1], r[1]);
      line[2] = Math.max(line[2], r[2]);
      line[3] = Math.max(line[3], r[3]);
    } else lines.push([...r]);
  }
  return lines.map((l) => l.map((v) => Math.round(v * 100) / 100) as Rect);
}

export function contains([x1, y1, x2, y2]: Rect, x: number, y: number, tolerance = 1): boolean {
  return x >= x1 - tolerance && x <= x2 + tolerance && y >= y1 - tolerance && y <= y2 + tolerance;
}

/** The text of a selection, cleaned: line-break hyphens joined, spaces collapsed. */
export function cleanSelectedText(text: string): string {
  return text
    .replace(/(\p{L})-\s*\n\s*(\p{Ll})/gu, '$1$2')
    .replace(/\s+/g, ' ')
    .trim();
}

/** "p. 81" — the printed page label when the PDF has one, else the page number. */
export function locatorFor(page: number, label: string | null): string {
  return `p. ${label && label.trim() ? label.trim() : page}`;
}
