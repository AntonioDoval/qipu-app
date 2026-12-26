// Between the phone's Text view and the page itself: a passage of the running text as a highlight on
// the page (its place in PDF points and its quote), and the page's highlights as stretches of the
// running text. Both ways go through `from` (reflow.ts): the piece of the PDF each letter came from.

import type { TextQuote } from '@/data/types';
import { cleanSelectedText, mergeLines, normalize, type Rect } from '@/components/reader/geometry';
import type { PageItem, Paragraph } from './reflow';

/** How wide some text is in a font; only the proportions between its letters matter. */
export type Measure = (text: string, family: string) => number;

/** How far a line of text reaches over and under its baseline, in letter sizes (as a selection on the page). */
const ASCENT = 0.81;
const DESCENT = 0.19;

/** Letters `start` to `end` (not included) of a paragraph. */
export interface Stretch {
  paragraph: number;
  start: number;
  end: number;
}

/** The place on the page of letters `a` to `b` (not included) of a piece of text. */
function placeOf(item: PageItem, a: number, b: number, measure: Measure): Rect | null {
  const m = item.transform;
  const str = item.str ?? '';
  if (!m || !str) return null;
  const family = item.family ?? 'sans-serif';
  const whole = measure(str, family) || 1;
  const width = item.width ?? 0;
  const [s, e] = [a, b].map((n) => (measure(str.slice(0, n), family) / whole) * width);
  const size = Math.abs(item.height ?? 0) || Math.hypot(m[2], m[3]) || 1;
  // Along the line and up from it, for text that is not level.
  const length = Math.hypot(m[0], m[1]) || 1;
  const [cos, sin] = [m[0] / length, m[1] / length];
  const at = (along: number, up: number) => [m[4] + along * cos - up * sin, m[5] + along * sin + up * cos] as const;
  return normalize([...at(s, -DESCENT * size), ...at(e, ASCENT * size)]);
}

/** Selected stretches of a page's running text, as a highlight on the page. */
export function highlightFrom(items: PageItem[], text: Paragraph[], chosen: Stretch[], measure: Measure): { rects: Rect[]; text: string; quote: TextQuote } | null {
  const rects: Rect[] = [];
  const words: string[] = [];
  /** The letters of each piece of the PDF that were chosen: from the first to the last. */
  const pieces = new Map<number, [number, number]>();
  for (const { paragraph, start, end } of chosen) {
    const p = text[paragraph];
    if (!p) continue;
    words.push(p.text.slice(start, end));
    for (const at of p.from.slice(start, end)) {
      if (!at) continue;
      const piece = pieces.get(at[0]);
      if (piece) {
        piece[0] = Math.min(piece[0], at[1]);
        piece[1] = Math.max(piece[1], at[1] + 1);
      } else pieces.set(at[0], [at[1], at[1] + 1]);
    }
  }
  const exact = cleanSelectedText(words.join(' '));
  if (!exact || !pieces.size) return null;
  for (const [n, [a, b]] of pieces) {
    const rect = items[n].str?.slice(a, b).trim() ? placeOf(items[n], a, b, measure) : null;
    if (rect) rects.push(rect);
  }

  const first = chosen[0];
  const last = chosen[chosen.length - 1];
  const before = [...text.slice(0, first.paragraph).map((p) => p.text), text[first.paragraph].text.slice(0, first.start)].join(' ');
  const after = [text[last.paragraph].text.slice(last.end), ...text.slice(last.paragraph + 1).map((p) => p.text)].join(' ');
  // Counted as on the page: every piece of text, one after the other.
  const upTo = (n: number) => items.slice(0, n).reduce((sum, it) => sum + (it.str?.length ?? 0), 0);
  const order = [...pieces.keys()];
  const [from, to] = [Math.min(...order), Math.max(...order)];
  return {
    rects: mergeLines(rects),
    text: exact,
    quote: {
      exact,
      prefix: cleanSelectedText(before.slice(-40)),
      suffix: cleanSelectedText(after.slice(0, 40)),
      start: upTo(from) + pieces.get(from)![0],
      end: upTo(to) + pieces.get(to)![1],
    },
  };
}

/** A paragraph cut where its highlights start and end. `id`: the highlight a part belongs to. */
export interface Part {
  text: string;
  id: string | null;
}

/** The paragraphs of a page, cut by the highlights on it (`marks`; where two overlap, the later one shows). */
export function markedParts(items: PageItem[], text: Paragraph[], marks: { id: string; rects: Rect[] }[], measure: Measure): Part[][] {
  /** For each piece of the PDF under a highlight, whose each of its letters is. */
  const owners = new Map<number, (string | null)[]>();
  if (marks.length)
    items.forEach((item, n) => {
      const length = item.str?.length ?? 0;
      const all = placeOf(item, 0, length, measure);
      if (!all) return;
      const middle = (all[1] + all[3]) / 2;
      for (const { id, rects } of marks)
        for (const [x1, y1, x2, y2] of rects.map(normalize)) {
          if (middle < y1 || middle > y2 || all[2] <= x1 || all[0] >= x2) continue;
          const own = owners.get(n) ?? Array<string | null>(length).fill(null);
          owners.set(n, own);
          for (let i = 0; i < length; i++) {
            const c = placeOf(item, i, i + 1, measure)!;
            const x = (c[0] + c[2]) / 2;
            if (x > x1 && x < x2) own[i] = id;
          }
        }
    });

  return text.map((p) => {
    const parts: Part[] = [];
    const idOf = (at: Paragraph['from'][number]) => (at ? (owners.get(at[0])?.[at[1]] ?? null) : null);
    for (let i = 0; i < p.text.length; i++) {
      // A space added between two lines goes with the letters around it, when both are of the same highlight.
      const id = p.from[i] ? idOf(p.from[i]) : idOf(p.from[i - 1] ?? null) === idOf(p.from[i + 1] ?? null) ? idOf(p.from[i - 1] ?? null) : null;
      const last = parts[parts.length - 1];
      if (last && last.id === id) last.text += p.text[i];
      else parts.push({ text: p.text[i], id });
    }
    return parts;
  });
}
