// Highlights already in a PDF (made in Acrobat, Preview, Zotero, a tablet app…) become Qipu
// annotations (spec §6, "Highlights already in the PDF"). This file only reads: the PDF is never
// changed. pdf.js gives each annotation's kind, color, area and note; the highlighted words are
// found in the page's text, where the highlight's areas cover it.

import type { TextContent, TextItem } from 'pdfjs-dist/types/src/display/api';
import type { AnnotationKind, CommentPosition, TextQuote } from '@/data';
import { cleanSelectedText, locatorFor } from '@/components/reader/geometry';

type Rect = [number, number, number, number];

/** One annotation found in the PDF, ready to become a Qipu annotation (once its color is chosen). */
export interface FoundAnnotation {
  /** Where it is in the PDF file ("12R"): remembered, so importing again doesn't duplicate it. */
  ref: string;
  kind: Extract<AnnotationKind, 'highlight' | 'comment' | 'square' | 'circle' | 'ink'>;
  /** Its color in the PDF ("#ffeb3b"); null when the PDF gives none (shown as yellow). */
  color: string | null;
  page: number;
  locator: string;
  rects?: Rect[];
  box?: Rect;
  paths?: [number, number][][];
  comment?: CommentPosition;
  /** A highlight's words, or a comment's own words. */
  text: string | null;
  quote?: TextQuote;
  /** Set when Qipu itself wrote this annotation (an "annotated" download): the Qipu annotation's id. */
  qipuId?: string;
}

/** What one PDF holds: annotations to bring in, and how many others were left out. */
export interface PdfAnnotations {
  found: FoundAnnotation[];
  /** Stamps, lines, polygons…: not brought in (links, form fields and popups are not counted). */
  skipped: number;
}

/** The parts of pdf.js's annotation data this file reads. */
export interface RawAnnotation {
  id: string;
  subtype: string;
  rect: number[];
  color?: Uint8ClampedArray | number[] | null;
  contentsObj?: { str?: string } | null;
  quadPoints?: Float32Array | number[] | null;
  inkLists?: (Float32Array | number[])[] | null;
  inReplyTo?: string | null;
}

const HIGHLIGHTS = new Set(['Highlight', 'Underline', 'StrikeOut', 'Squiggly']);
const NOT_COUNTED = new Set(['Link', 'Widget', 'Popup']);

const hex = (c: RawAnnotation['color']): string | null =>
  c && c.length >= 3 ? '#' + [...c].slice(0, 3).map((v) => Math.round(v).toString(16).padStart(2, '0')).join('') : null;

const round = (v: number) => Math.round(v * 100) / 100;
const rectOf = (r: number[]): Rect => [round(Math.min(r[0], r[2])), round(Math.min(r[1], r[3])), round(Math.max(r[0], r[2])), round(Math.max(r[1], r[3]))];

/** pdf.js gives each quad as 8 numbers (4 corners); one rectangle per quad. */
function quadRects(quads: ArrayLike<number> | null | undefined, rect: number[]): Rect[] {
  if (!quads || quads.length < 8) return [rectOf(rect)];
  const out: Rect[] = [];
  for (let i = 0; i + 8 <= quads.length; i += 8) {
    const xs = [quads[i], quads[i + 2], quads[i + 4], quads[i + 6]];
    const ys = [quads[i + 1], quads[i + 3], quads[i + 5], quads[i + 7]];
    out.push([round(Math.min(...xs)), round(Math.min(...ys)), round(Math.max(...xs)), round(Math.max(...ys))]);
  }
  return out;
}

/**
 * The words a highlight covers, with their place in the page's text (the same offsets the reader
 * uses: the page's text items one after another). A character counts when its middle lies inside
 * one of the areas, on that area's line.
 */
export function wordsUnder(rects: Rect[], items: TextContent['items']): { text: string; quote: TextQuote } | null {
  let offset = 0;
  const all: string[] = [];
  let start = -1;
  let end = -1;
  const parts: string[] = [];
  let lastItem = -1;
  items.forEach((raw, index) => {
    if (!('str' in raw)) return;
    const item = raw as TextItem;
    const str = item.str;
    all.push(str);
    const [, , , , x, y] = item.transform;
    const height = item.height || Math.abs(item.transform[3]) || 10;
    const width = item.width;
    const middleY = y + height * 0.35;
    if (str.length && width > 0) {
      const step = width / str.length;
      let picked = '';
      for (let k = 0; k < str.length; k++) {
        const cx = x + step * (k + 0.5);
        const hit = rects.some(([x1, y1, x2, y2]) => cx >= x1 && cx <= x2 && middleY >= y1 && middleY <= y2);
        if (!hit) continue;
        if (start < 0) start = offset + k;
        end = offset + k + 1;
        picked += str[k];
      }
      if (picked) {
        if (lastItem >= 0 && (index !== lastItem + 1 || (items[lastItem] as TextItem).hasEOL)) parts.push(' ');
        parts.push(picked);
        lastItem = index;
      }
    }
    offset += str.length;
  });
  const exact = cleanSelectedText(parts.join(''));
  if (!exact || start < 0) return null;
  const page = all.join('');
  return {
    text: exact,
    quote: {
      exact,
      prefix: cleanSelectedText(page.slice(Math.max(0, start - 40), start)),
      suffix: cleanSelectedText(page.slice(end, end + 40)),
      start,
      end,
    },
  };
}

/**
 * One page's annotations. `width` is the page's width in PDF points (a highlight's note is placed
 * just right of the highlight, kept on the page).
 */
export function pageAnnotations(
  raw: RawAnnotation[],
  page: number,
  pageLabel: string | null,
  text: TextContent['items'],
  width: number,
): PdfAnnotations {
  const found: FoundAnnotation[] = [];
  let skipped = 0;
  const locator = locatorFor(page, pageLabel);
  // Replies to an annotation (a conversation in Acrobat) are added to its note.
  const replies = new Map<string, string[]>();
  for (const a of raw) {
    const words = a.contentsObj?.str?.trim();
    if (a.inReplyTo && words) replies.set(a.inReplyTo, [...(replies.get(a.inReplyTo) ?? []), words]);
  }
  const noteOf = (a: RawAnnotation) => [a.contentsObj?.str?.trim(), ...(replies.get(a.id) ?? [])].filter((s) => !!s).join('\n\n') || null;

  for (const a of raw) {
    if (a.inReplyTo || NOT_COUNTED.has(a.subtype)) continue;
    const color = hex(a.color);
    const base = { ref: a.id, color, page, locator };
    if (HIGHLIGHTS.has(a.subtype)) {
      const rects = quadRects(a.quadPoints, a.rect);
      const words = wordsUnder(rects, text);
      // Qipu needs the quoted text; a highlight on a scanned page (no text) keeps an empty quote.
      found.push({ ...base, kind: 'highlight', rects, text: words?.text ?? '', quote: words?.quote ?? { exact: '', prefix: '', suffix: '' } });
      const note = noteOf(a);
      if (note) {
        // A highlight's note becomes a comment icon just right of the highlight's first line.
        const [, , x2, y2] = rects[0];
        found.push({ ...base, ref: `${a.id}#note`, kind: 'comment', comment: { at: [Math.min(x2 + 4, width - 20), y2], show: 'icon' }, text: note });
      }
    } else if (a.subtype === 'FreeText' || a.subtype === 'Text') {
      const note = noteOf(a);
      if (!note) continue;
      const [x1, , , y2] = rectOf(a.rect);
      found.push({ ...base, kind: 'comment', comment: { at: [x1, y2], show: a.subtype === 'FreeText' ? 'text' : 'icon' }, text: note });
    } else if (a.subtype === 'Square' || a.subtype === 'Circle') {
      found.push({ ...base, kind: a.subtype === 'Square' ? 'square' : 'circle', box: rectOf(a.rect), text: null });
    } else if (a.subtype === 'Ink' && a.inkLists?.length) {
      const paths = a.inkLists
        .map((list) => {
          const pts: [number, number][] = [];
          for (let i = 0; i + 1 < list.length; i += 2) pts.push([round(list[i]), round(list[i + 1])]);
          return pts;
        })
        .filter((p) => p.length);
      if (paths.length) found.push({ ...base, kind: 'ink', paths, text: null });
    } else {
      skipped++;
    }
  }
  return { found, skipped };
}

/**
 * Annotations Qipu wrote itself (in an "annotated" download) carry the name "qipu-<id>-<n>".
 * pdf.js doesn't give annotation names, so they are read with pdf-lib: PDF reference ("12R") → id.
 */
export async function qipuWrittenIds(bytes: Uint8Array): Promise<Map<string, string>> {
  const { PDFDocument, PDFName, PDFRef, PDFArray, PDFDict, PDFString, PDFHexString } = await import('pdf-lib');
  const out = new Map<string, string>();
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false });
  for (const page of doc.getPages()) {
    const annots = page.node.lookupMaybe(PDFName.of('Annots'), PDFArray);
    if (!annots) continue;
    for (let i = 0; i < annots.size(); i++) {
      const ref = annots.get(i);
      if (!(ref instanceof PDFRef)) continue;
      const dict = doc.context.lookupMaybe(ref, PDFDict);
      const nm = dict?.lookupMaybe(PDFName.of('NM'), PDFString, PDFHexString)?.decodeText();
      const id = nm?.match(/^qipu-([0-9a-f-]{36})-\d+$/i)?.[1];
      if (id) out.set(refName(ref.objectNumber, ref.generationNumber), id);
    }
  }
  return out;
}

/** How pdf.js names a PDF reference: "12R", or "12R3" when the generation isn't 0. */
export function refName(objectNumber: number, generation: number): string {
  return generation === 0 ? `${objectNumber}R` : `${objectNumber}R${generation}`;
}
