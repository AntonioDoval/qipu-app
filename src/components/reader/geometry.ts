// Geometry of highlights. Positions are stored in PDF points (x right, y up, origin at the
// page's bottom-left), so they do not depend on zoom; on screen they become percentages of the page.

import type { Annotation, HighlightFragment } from '@/data/types';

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

/** "17" from "17-32" / "17–32" / "17": the printed number of the text's first page. */
export function firstPrintedPage(pages: string | undefined): { start: number; end: number | null } | null {
  const m = pages?.trim().match(/^(\d+)\s*(?:[-–—]+\s*(\d+))?$/);
  if (!m) return null;
  const start = Number(m[1]);
  const end = m[2] ? Number(m[2]) : null;
  return end !== null && end < start ? null : { start, end };
}

/**
 * The page number to cite for a PDF page, best clue first:
 *   1. the first page the user set for this PDF (metadata.firstPage)
 *   2. the PDF's own page labels, when they are real ones ("xii", "17"), not just 1, 2, 3…
 *   3. the pages in the details ("17-32"): PDF page 1 = 17. If the PDF has one page more than the
 *      range (a cover sheet, as JSTOR adds), PDF page 2 = 17.
 *   4. the PDF page number.
 */
export function printedPage(opts: {
  page: number;
  pdfLabel: string | null;
  firstPage: number | null;
  pagesField: string | undefined;
  pageCount: number | null;
}): string {
  const { page, pdfLabel, firstPage, pageCount } = opts;
  if (firstPage !== null && Number.isFinite(firstPage)) return String(firstPage + page - 1);
  if (pdfLabel && pdfLabel.trim() && pdfLabel.trim() !== String(page)) return pdfLabel.trim();
  const range = firstPrintedPage(opts.pagesField);
  if (range && range.start > 1) {
    const length = range.end !== null ? range.end - range.start + 1 : null;
    const cover = length !== null && pageCount !== null && pageCount === length + 1;
    if (cover) return page === 1 ? String(page) : String(range.start + page - 2);
    return String(range.start + page - 1);
  }
  return String(page);
}

/** "Mauss 1925, p. 81": author and year, the way it is cited in a paper. */
export function authorDate(authors: string, year: number | null, fallback: string): string {
  const who = authors || fallback;
  return year !== null ? `${who} ${year}` : who;
}


/** The pieces of a highlight, in order: the first one, then the ones added with "continue". */
export function fragmentsOf(a: Pick<Annotation, 'page' | 'position' | 'quote' | 'text'>): HighlightFragment[] {
  if (!a.position || !('rects' in a.position) || a.page === null) return [];
  const first: HighlightFragment = { page: a.page, rects: a.position.rects, text: a.quote?.exact ?? a.text ?? '' };
  return [first, ...(a.position.more ?? [])];
}

/** "p. 8", or "pp. 8–9" when the pieces are on several pages. */
export function locatorForPages(pages: number[], labelOf: (page: number) => string): string {
  const unique = [...new Set(pages)].sort((x, y) => x - y);
  if (unique.length === 0) return '';
  const first = labelOf(unique[0]);
  const last = labelOf(unique[unique.length - 1]);
  return unique.length === 1 || first === last ? `p. ${first}` : `pp. ${first}–${last}`;
}

export const FRAGMENT_JOIN = ' (…) ';

/** Add pieces to a highlight: its position, joined text and locator after the change. */
export function continueHighlight(
  a: Pick<Annotation, 'page' | 'position' | 'quote' | 'text'>,
  added: HighlightFragment[],
  labelOf: (page: number) => string,
): { position: { rects: Rect[]; more: HighlightFragment[] }; text: string; locator: string } {
  const position = a.position && 'rects' in a.position ? a.position : { rects: [] as Rect[] };
  const more = [...(position.more ?? []), ...added];
  const all = [...fragmentsOf(a), ...added];
  return {
    position: { rects: position.rects as Rect[], more },
    text: [a.text ?? '', ...added.map((f) => f.text)].filter(Boolean).join(FRAGMENT_JOIN),
    locator: locatorForPages(all.map((f) => f.page), labelOf),
  };
}

// ── Shapes and pen (PDF points) ──────────────────────────────────────────────

export type Point = [number, number];

/** A box from two corners, in any order. */
export function boxFrom(a: Point, b: Point): Rect {
  return normalize([a[0], a[1], b[0], b[1]]);
}

/** Five-pointed star inside a box: ten points, outer and inner, starting at the top. */
export function starPoints([x1, y1, x2, y2]: Rect): Point[] {
  const cx = (x1 + x2) / 2;
  const cy = (y1 + y2) / 2;
  const rx = (x2 - x1) / 2;
  const ry = (y2 - y1) / 2;
  return Array.from({ length: 10 }, (_, i) => {
    const r = i % 2 === 0 ? 1 : 0.42;
    const angle = Math.PI / 2 + (i * Math.PI) / 5; // y up: the first point is the top
    return [cx + rx * r * Math.cos(angle), cy + ry * r * Math.sin(angle)] as Point;
  });
}

export function distanceToSegment([px, py]: Point, [ax, ay]: Point, [bx, by]: Point): number {
  const dx = bx - ax;
  const dy = by - ay;
  const len = dx * dx + dy * dy;
  const t = len ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len)) : 0;
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

/** Is a point on (near) a drawing's line? Shapes are hit on their outline, not inside, so text inside stays selectable. */
export function hitsDrawing(
  kind: 'square' | 'circle' | 'star' | 'ink',
  position: { box?: Rect; paths?: Point[][] },
  p: Point,
  tolerance = 5,
): boolean {
  if (kind === 'ink') {
    return (position.paths ?? []).some((path) =>
      path.length === 1 ? Math.hypot(p[0] - path[0][0], p[1] - path[0][1]) <= tolerance : path.slice(1).some((q, i) => distanceToSegment(p, path[i], q) <= tolerance),
    );
  }
  const box = position.box;
  if (!box) return false;
  const [x1, y1, x2, y2] = box;
  if (kind === 'circle') {
    const rx = (x2 - x1) / 2 || 1;
    const ry = (y2 - y1) / 2 || 1;
    const d = Math.hypot((p[0] - (x1 + x2) / 2) / rx, (p[1] - (y1 + y2) / 2) / ry);
    return Math.abs(d - 1) * Math.min(rx, ry) <= tolerance;
  }
  const outline: Point[] = kind === 'star' ? starPoints(box) : [[x1, y1], [x2, y1], [x2, y2], [x1, y2]];
  return outline.some((q, i) => distanceToSegment(p, q, outline[(i + 1) % outline.length]) <= tolerance);
}

/** Fewer points for a pen stroke: drop points closer than `min` to the last kept one; round to 0.1 pt. */
export function simplifyPath(path: Point[], min = 1.2): Point[] {
  const out: Point[] = [];
  for (const p of path) {
    const last = out[out.length - 1];
    if (!last || Math.hypot(p[0] - last[0], p[1] - last[1]) >= min) out.push(p);
  }
  const end = path[path.length - 1];
  if (end && out[out.length - 1] !== end && out.length > 0) out.push(end);
  return out.map(([x, y]) => [Math.round(x * 10) / 10, Math.round(y * 10) / 10] as Point);
}

/** The top of a drawing (PDF y is up), to scroll to it. */
export function drawingTop(position: { box?: Rect; paths?: Point[][] }): number | null {
  if (position.box) return position.box[3];
  const ys = (position.paths ?? []).flat().map((p) => p[1]);
  return ys.length ? Math.max(...ys) : null;
}

/**
 * Comments (text on the page, or an icon): sizes in PDF points, shared by the screen and the
 * annotated PDF download so both look the same.
 */
export const COMMENT_BOX = { fontPt: 10, lineHeight: 1.3, padPt: 4, maxWidthPt: 200, iconPt: 18 } as const;

/** Is this annotation a comment with a place on the page? */
export function commentAt(a: Pick<Annotation, 'kind' | 'position'>): { at: Point; show: 'text' | 'icon' } | null {
  if (a.kind !== 'comment' || !a.position || !('at' in a.position)) return null;
  return { at: a.position.at, show: a.position.show === 'text' ? 'text' : 'icon' };
}

/** How high an annotation sits on its page (PDF coordinates: larger = higher), to list them in reading order. */
export function annotationTop(a: Pick<Annotation, 'kind' | 'position'>): number {
  if (!a.position) return 0;
  const comment = commentAt(a);
  if (comment) return comment.at[1];
  if ('rects' in a.position) return Math.max(...(a.position.rects as Rect[]).map((r) => r[3]));
  return drawingTop(a.position as { box?: Rect; paths?: [number, number][][] }) ?? 0;
}
