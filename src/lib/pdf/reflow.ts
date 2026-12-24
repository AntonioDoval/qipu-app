// A PDF page as running text, for the phone's Text view: the lines of the page joined into
// paragraphs that fit any width. A PDF does not say where its paragraphs are, so they are worked out
// from where each line starts and ends, the space between lines and the size of the letters.
// Every letter remembers the piece of the PDF it came from, so a passage of the running text can be
// highlighted on the page, and the other way round (textPlaces.ts).

/** A piece of text as pdf.js gives it. `transform[4]`, `[5]`: where it starts, in PDF points (y goes up). */
export interface PageItem {
  str?: string;
  hasEOL?: boolean;
  transform?: number[];
  width?: number;
  height?: number;
  /** The font a browser shows it with, to know how wide each letter is. */
  family?: string;
}

/** Where a letter comes from: the piece of text (its number on the page) and the letter in it. Null: a space added here. */
export type Source = readonly [item: number, char: number] | null;

/** Text in which every letter knows where it comes from (`from` is as long as `text`). */
interface Traced {
  text: string;
  from: Source[];
}

export interface Paragraph extends Traced {
  /** Larger than the page's normal text (a title), smaller (a footnote, a caption), or neither. */
  kind: 'heading' | 'body' | 'small';
}

interface Line extends Traced {
  left: number;
  right: number;
  y: number;
  size: number;
}

const SENTENCE_END = /[.!?:;…]["”’»)\]\d]*$/u;
const PAGE_NUMBER = /^[-–—[\s]*(\d{1,4}|[ivxlc]{1,7})[\]\s\-–—]*$/i;

/** Every run of spaces as one, and none at the ends. */
function tidy({ text, from }: Traced): Traced {
  const out: Traced = { text: '', from: [] };
  for (let i = 0; i < text.length; i++) {
    const space = /\s/.test(text[i]);
    if (space && (!out.text || out.text.endsWith(' '))) continue;
    out.text += space ? ' ' : text[i];
    out.from.push(from[i]);
  }
  if (out.text.endsWith(' ')) return { text: out.text.slice(0, -1), from: out.from.slice(0, -1) };
  return out;
}

/** The lines of a page, in the order the PDF has them. */
function linesOf(items: PageItem[]): Line[] {
  const lines: Line[] = [];
  let line: (Line & { chars: number }) | null = null;
  let ended = false;
  const close = () => {
    if (line?.text.trim()) lines.push({ ...line, ...tidy(line) });
    line = null;
  };
  for (const [n, item] of items.entries()) {
    const { str = '', transform: m } = item;
    if (str && m) {
      const [x, y] = [m[4], m[5]];
      const size = Math.abs(item.height ?? 0) || Math.hypot(m[2], m[3]) || 1;
      const width = item.width ?? 0;
      // A note's raised number is reported as a line of its own: it stays in the line it belongs to.
      const same: boolean = !!line && Math.abs(y - line.y) < 0.6 * Math.max(size, line.size) && x > line.right - size;
      if (line && !same && (ended || Math.abs(y - line.y) > 0.6 * Math.max(size, line.size))) close();
      if (!line) line = { text: '', from: [], left: x, right: x, y, size, chars: 0 };
      const l: Line & { chars: number } = line;
      if (l.text && !/\s$/.test(l.text) && !/^\s/.test(str) && x - l.right > 0.2 * size) {
        l.text += ' ';
        l.from.push(null);
      }
      l.text += str;
      for (let i = 0; i < str.length; i++) l.from.push([n, i]);
      if (str.trim()) {
        l.left = Math.min(l.left, x);
        l.right = Math.max(l.right, x + width);
        // The line's size is that of most of its letters.
        if (str.length > l.chars) {
          l.size = size;
          l.y = y;
          l.chars = str.length;
        }
      }
      ended = false;
    }
    if (item.hasEOL) ended = true;
  }
  close();
  return lines;
}

/** The value most of the text has (each line counts by its length). */
function usual(lines: Line[], value: (l: Line) => number): number {
  const weight = new Map<number, number>();
  for (const l of lines) {
    const v = Math.round(value(l) * 2) / 2;
    weight.set(v, (weight.get(v) ?? 0) + l.text.length);
  }
  return [...weight].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 0;
}

const median = (list: number[]) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)] ?? 0;

/** The page's number, alone or beside the running title, at the very top or bottom: not part of the text. */
function withoutPageNumbers(lines: Line[], gap: number): Line[] {
  if (lines.length < 3) return lines.filter((l) => !PAGE_NUMBER.test(l.text));
  const top = Math.max(...lines.map((l) => l.y));
  const bottom = Math.min(...lines.map((l) => l.y));
  const alone = (l: Line) => lines.every((o) => Math.abs(o.y - l.y) < 2 || Math.abs(o.y - l.y) > 1.3 * gap);
  return lines.filter((l) => {
    const edge = Math.abs(l.y - top) < 2 || Math.abs(l.y - bottom) < 2;
    if (!edge) return true;
    if (PAGE_NUMBER.test(l.text)) return false;
    return !(l.text.length < 90 && /^\d{1,4}\s+\D|\D\s+\d{1,4}$/.test(l.text) && alone(l));
  });
}

/** Adds a line to a paragraph: a word cut at the end of the line is put together again. */
function join(a: Traced, b: Traced): Traced {
  if (/\p{L}[-\u00AD\u2010]$/u.test(a.text) && /^\p{Ll}/u.test(b.text)) return { text: a.text.slice(0, -1) + b.text, from: [...a.from.slice(0, -1), ...b.from] };
  if (/[-–—/]$/.test(a.text)) return { text: a.text + b.text, from: [...a.from, ...b.from] };
  return { text: `${a.text} ${b.text}`, from: [...a.from, null, ...b.from] };
}

export function reflow(items: PageItem[]): Paragraph[] {
  const all = linesOf(items);
  if (!all.length) return [];
  const size = usual(all, (l) => l.size);
  const gaps = all.slice(1).flatMap((l, i) => {
    const g = all[i].y - l.y;
    return g > 0.5 * size && g < 4 * size ? [g] : [];
  });
  const gap = median(gaps) || 1.2 * size;
  const lines = withoutPageNumbers(all, gap);
  if (!lines.length) return [];

  const paragraphs: Paragraph[] = [];
  let current: { lines: Line[]; hanging: boolean } | null = null;
  const close = () => {
    if (!current) return;
    const { text, from } = current.lines.slice(1).reduce<Traced>(join, current.lines[0]);
    const s = median(current.lines.map((l) => l.size));
    const kind = s > 1.12 * size && text.length < 250 ? 'heading' : s < 0.92 * size ? 'small' : 'body';
    paragraphs.push({ text, from, kind });
    current = null;
  };

  for (const line of lines) {
    if (current) {
      const { lines: own, hanging }: { lines: Line[]; hanging: boolean } = current;
      const last = own[own.length - 1];
      const down = last.y - line.y;
      const ends = SENTENCE_END.test(last.text);
      const step = 0.7 * line.size;
      // How far lines reach in this column (the ones that start near this one).
      const reach = Math.max(...lines.filter((l) => Math.abs(l.left - line.left) < 8 * line.size).map((l) => l.right));
      const short = last.right < reach - 0.12 * Math.max(1, reach - line.left);
      const resized = Math.abs(line.size - last.size) > 0.1 * Math.max(line.size, last.size);
      const spaced = down > 1.45 * Math.max(gap, line.size);
      const indented = down > 0 && line.left - last.left > step;
      const outdented = down > 0 && last.left - line.left > step;
      const starts =
        resized ||
        spaced ||
        (indented && (ends || short)) || // a first line set in
        (hanging && outdented) || // the next entry of a bibliography
        (short && ends); // the line before stopped halfway
      if (starts) close();
      // Lines after the first set in: an entry of a bibliography.
      else if (indented && own.length === 1) current.hanging = true;
    }
    if (current) current.lines.push(line);
    else current = { lines: [line], hanging: false };
  }
  close();
  return paragraphs;
}
