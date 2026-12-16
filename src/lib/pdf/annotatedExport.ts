// "Download annotated PDF" (spec §6): a copy of the PDF with Qipu's annotations written as
// standard, editable PDF annotations — Highlight, Square, Circle, Polygon (star), Ink (pen),
// FreeText (a comment shown as text) and Text (a comment shown as an icon, a "sticky note") —
// in their exact colors, each with its own appearance (so every viewer shows it the same).
// The color's name goes in the annotation's Subject; notes and tags go in its comment (Contents).
// Runs in the browser; the original file is never changed.

import type { PDFContext, PDFFont, PDFRef } from 'pdf-lib';
import { COMMENT_BOX, starPoints, type Point, type Rect } from '@/components/reader/geometry';
import { C } from '@/lib/tokens';

export interface ExportAnnotation {
  id: string;
  kind: 'highlight' | 'square' | 'circle' | 'star' | 'ink' | 'comment';
  /** The color's hex value, e.g. "#F0E442". */
  color: string;
  /** "Key argument" — optional name of the color. */
  colorName: string | null;
  /** Pieces: one for most annotations, several for a continued highlight. */
  pieces: { page: number; rects?: Rect[]; box?: Rect; paths?: Point[][]; at?: Point; show?: 'text' | 'icon' }[];
  /** What goes in the comment: notes attached to it, its tags (a comment's own words, for comments). */
  comment: string;
  /** Comments: the words shown on the page. */
  words?: string;
  /** Brought in from this PDF annotation ("12R"): the original is taken out, this one replaces it. */
  replaces?: string;
  createdAt: string;
}

const STROKE = 2;
const HIGHLIGHT_OPACITY = 0.4;

export function hexToRgb(hex: string): [number, number, number] {
  const m = hex.match(/^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i);
  if (!m) return [1, 0.9, 0.3];
  return [m[1], m[2], m[3]].map((h) => Math.round((parseInt(h, 16) / 255) * 1000) / 1000) as [number, number, number];
}

/** PDF date: D:YYYYMMDDHHmmSSZ */
export function pdfDate(iso: string): string {
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, '0');
  return `D:${d.getUTCFullYear()}${p(d.getUTCMonth() + 1)}${p(d.getUTCDate())}${p(d.getUTCHours())}${p(d.getUTCMinutes())}${p(d.getUTCSeconds())}Z`;
}

const n = (v: number) => (Math.round(v * 100) / 100).toString();

/** Bounding box of points, grown by `pad`. */
function bounds(points: Point[], pad: number): Rect {
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  return [Math.min(...xs) - pad, Math.min(...ys) - pad, Math.max(...xs) + pad, Math.max(...ys) + pad];
}

/** Ellipse inside a box with four Bézier curves (k = 0.5523). */
function ellipsePath([x1, y1, x2, y2]: Rect): string {
  const cx = (x1 + x2) / 2;
  const cy = (y1 + y2) / 2;
  const rx = (x2 - x1) / 2;
  const ry = (y2 - y1) / 2;
  const k = 0.5523;
  return [
    `${n(cx + rx)} ${n(cy)} m`,
    `${n(cx + rx)} ${n(cy + ry * k)} ${n(cx + rx * k)} ${n(cy + ry)} ${n(cx)} ${n(cy + ry)} c`,
    `${n(cx - rx * k)} ${n(cy + ry)} ${n(cx - rx)} ${n(cy + ry * k)} ${n(cx - rx)} ${n(cy)} c`,
    `${n(cx - rx)} ${n(cy - ry * k)} ${n(cx - rx * k)} ${n(cy - ry)} ${n(cx)} ${n(cy - ry)} c`,
    `${n(cx + rx * k)} ${n(cy - ry)} ${n(cx + rx)} ${n(cy - ry * k)} ${n(cx + rx)} ${n(cy)} c`,
  ].join('\n');
}

/** Lines of a comment's words that fit in `maxWidth` (characters the font lacks become "?"). */
export function wrapWords(words: string, width: (s: string) => number, maxWidth: number): string[] {
  const lines: string[] = [];
  for (const paragraph of words.replace(/\r/g, '').split('\n')) {
    let line = '';
    for (const word of paragraph.split(/ +/)) {
      const next = line ? `${line} ${word}` : word;
      if (!line || width(next) <= maxWidth) {
        line = next;
        continue;
      }
      lines.push(line);
      line = word;
    }
    // A single word longer than the box is cut into pieces that fit.
    while (line.length > 1 && width(line) > maxWidth) {
      let k = line.length - 1;
      while (k > 1 && width(line.slice(0, k)) > maxWidth) k--;
      lines.push(line.slice(0, k));
      line = line.slice(k);
    }
    lines.push(line);
  }
  return lines;
}

/** A comment as visible text: the box, its lines and its look, in page coordinates. */
function textBoxOps(at: Point, words: string, font: PDFFont, rgb: [number, number, number]): { rect: Rect; ops: string } {
  const { fontPt, lineHeight, padPt, maxWidthPt } = COMMENT_BOX;
  const supported = new Set(font.getCharacterSet());
  const clean = Array.from(words, (ch) => (ch === '\n' || supported.has(ch.codePointAt(0) ?? 0) ? ch : '?')).join('');
  const width = (s: string) => font.widthOfTextAtSize(s, fontPt);
  const lines = wrapWords(clean, width, maxWidthPt - 2 * padPt);
  const w = Math.min(maxWidthPt, Math.max(...lines.map(width), fontPt) + 2 * padPt);
  const lineStep = fontPt * lineHeight;
  const h = lines.length * lineStep + padPt;
  const [x, top] = at;
  const rect: Rect = [x, top - h, x + w, top];
  // Background: the color lightened like on screen (18% color, the rest the page's surface).
  const surface = hexToRgb(C.surface);
  const tint = rgb.map((v, i) => n(v * 0.18 + surface[i] * 0.82)).join(' ');
  const ink = hexToRgb(C.ink).join(' ');
  const text = lines
    .map((line, i) => {
      const baseline = top - padPt / 2 - i * lineStep - (lineStep + fontPt * 0.7) / 2;
      return `1 0 0 1 ${n(x + padPt)} ${n(baseline)} Tm ${font.encodeText(line).toString()} Tj`;
    })
    .join('\n');
  const ops = `${tint} rg ${n(x)} ${n(top - h)} ${n(w)} ${n(h)} re f\n${rgb.join(' ')} RG 0.75 w ${n(x)} ${n(top - h)} ${n(w)} ${n(h)} re S\nBT /Helv ${fontPt} Tf ${ink} rg\n${text}\nET`;
  return { rect, ops };
}

/** A comment as an icon: a small speech bubble in its color. */
function iconOps(at: Point, rgb: [number, number, number]): { rect: Rect; ops: string } {
  const s = COMMENT_BOX.iconPt;
  const [x, top] = at;
  const y = top - s;
  const k = s / 24; // drawn on a 24-unit grid, like the screen icon
  const p = (px: number, py: number) => `${n(x + px * k)} ${n(y + (24 - py) * k)}`;
  const bubble = [`${p(3, 4)} m`, `${p(21, 4)} l`, `${p(21, 17)} l`, `${p(9, 17)} l`, `${p(5, 20.5)} l`, `${p(5, 17)} l`, `${p(3, 17)} l`, 'h'].join(' ');
  const ink = hexToRgb(C.ink).join(' ');
  return { rect: [x, y, x + s, top], ops: `${rgb.join(' ')} rg ${ink} RG 0.8 w 1 j\n${bubble} B` };
}

/**
 * `documentComment`: the item's general comment, written as a sticky note at the top left of the
 * first page (every PDF viewer shows it; there is no standard "comment on the whole document").
 */
export async function annotatedPdf(
  original: Uint8Array,
  annotations: ExportAnnotation[],
  options: { author: string; documentComment?: string },
): Promise<Uint8Array> {
  const { PDFDocument, PDFHexString, PDFString, StandardFonts, PDFName, PDFArray, PDFDict, PDFRef: Ref } = await import('pdf-lib');
  const doc = await PDFDocument.load(original, { ignoreEncryption: true, updateMetadata: false });
  const pages = doc.getPages();
  const ctx: PDFContext = doc.context;

  // Annotations brought in from this PDF are written again from Qipu (with any changes made there),
  // so their originals are taken out, with their pop-ups and replies: nothing appears twice.
  const replaced = new Set(annotations.map((a) => a.replaces).filter((r): r is string => !!r));
  if (replaced.size) {
    const nameOf = (r: unknown) => (r instanceof Ref ? (r.generationNumber ? `${r.objectNumber}R${r.generationNumber}` : `${r.objectNumber}R`) : null);
    for (const page of pages) {
      const annots = page.node.lookupMaybe(PDFName.of('Annots'), PDFArray);
      if (!annots) continue;
      const keep = annots.asArray().filter((entry) => {
        if (replaced.has(nameOf(entry) ?? '')) return false;
        const dict = entry instanceof Ref ? ctx.lookupMaybe(entry, PDFDict) : undefined;
        const parent = nameOf(dict?.get(PDFName.of('Parent')));
        const replyTo = nameOf(dict?.get(PDFName.of('IRT')));
        return !(parent && replaced.has(parent)) && !(replyTo && replaced.has(replyTo));
      });
      if (keep.length !== annots.size()) page.node.set(PDFName.of('Annots'), ctx.obj(keep));
    }
  }
  const text = (s: string) => PDFHexString.fromText(s);

  // Comments shown as text are written with Helvetica (every PDF viewer has it).
  const needsFont = annotations.some((a) => a.kind === 'comment' && a.pieces.some((p) => p.show === 'text'));
  const font = needsFont ? await doc.embedFont(StandardFonts.Helvetica) : null;

  /** The annotation's look: a small drawing (Form XObject) in page coordinates. */
  const appearance = (rect: Rect, ops: string, multiply: boolean, withFont = false): PDFRef => {
    const resources = {
      ...(multiply ? { ExtGState: { GS0: { Type: 'ExtGState', BM: 'Multiply', ca: HIGHLIGHT_OPACITY, CA: HIGHLIGHT_OPACITY } } } : {}),
      ...(withFont && font ? { Font: { Helv: font.ref } } : {}),
    };
    const stream = ctx.stream(ops, { Type: 'XObject', Subtype: 'Form', BBox: rect, Resources: resources });
    return ctx.register(stream);
  };

  const general = options.documentComment?.trim();
  if (general && pages[0]) {
    const { x, y, height } = pages[0].getMediaBox();
    annotations = [
      { id: 'comment', kind: 'comment', color: C.paper, colorName: 'Comment', pieces: [{ page: 1, at: [x + 12, y + height - 12], show: 'icon' }], comment: general, createdAt: new Date().toISOString() },
      ...annotations,
    ];
  }

  for (const a of annotations) {
    const [r, g, b] = hexToRgb(a.color);
    const subject = a.colorName || (a.kind === 'highlight' ? 'Highlight' : a.kind === 'comment' ? 'Comment' : a.kind);
    a.pieces.forEach((piece, i) => {
      const page = pages[piece.page - 1];
      if (!page) return;
      let dict: Record<string, unknown> | null = null;
      let rect: Rect | null = null;
      let ops = '';
      if (a.kind === 'highlight' && piece.rects?.length) {
        rect = bounds(piece.rects.flatMap((q) => [[q[0], q[1]], [q[2], q[3]]] as Point[]), 1);
        // Upper-left, upper-right, lower-left, lower-right of each line.
        const quads = piece.rects.flatMap(([x1, y1, x2, y2]) => [x1, y2, x2, y2, x1, y1, x2, y1]);
        ops = `/GS0 gs ${r} ${g} ${b} rg\n${piece.rects.map(([x1, y1, x2, y2]) => `${n(x1)} ${n(y1)} ${n(x2 - x1)} ${n(y2 - y1)} re`).join('\n')}\nf`;
        dict = { Subtype: 'Highlight', QuadPoints: quads, CA: HIGHLIGHT_OPACITY };
      } else if ((a.kind === 'square' || a.kind === 'circle') && piece.box) {
        rect = bounds([[piece.box[0], piece.box[1]], [piece.box[2], piece.box[3]]], STROKE);
        const [x1, y1, x2, y2] = piece.box;
        const shape = a.kind === 'square' ? `${n(x1)} ${n(y1)} ${n(x2 - x1)} ${n(y2 - y1)} re` : ellipsePath(piece.box);
        ops = `${r} ${g} ${b} RG ${STROKE} w\n${shape}\nS`;
        dict = { Subtype: a.kind === 'square' ? 'Square' : 'Circle', BS: { W: STROKE }, RD: [STROKE, STROKE, STROKE, STROKE] };
      } else if (a.kind === 'star' && piece.box) {
        const pts = starPoints(piece.box);
        rect = bounds(pts, STROKE);
        ops = `${r} ${g} ${b} RG ${STROKE} w 1 j\n${pts.map((p, k) => `${n(p[0])} ${n(p[1])} ${k ? 'l' : 'm'}`).join('\n')}\nh S`;
        dict = { Subtype: 'Polygon', Vertices: pts.flat(), BS: { W: STROKE } };
      } else if (a.kind === 'comment' && piece.at && piece.show === 'text' && font) {
        ({ rect, ops } = textBoxOps(piece.at, a.words ?? a.comment, font, [r, g, b]));
        dict = { Subtype: 'FreeText', DA: PDFString.of(`/Helv ${COMMENT_BOX.fontPt} Tf ${hexToRgb(C.ink).join(' ')} rg`), BS: { W: 0.75 } };
      } else if (a.kind === 'comment' && piece.at) {
        ({ rect, ops } = iconOps(piece.at, [r, g, b]));
        dict = { Subtype: 'Text', Name: 'Comment', Open: false };
      } else if (a.kind === 'ink' && piece.paths?.length) {
        const all = piece.paths.flat();
        rect = bounds(all, STROKE);
        ops = `${r} ${g} ${b} RG ${STROKE} w 1 J 1 j\n${piece.paths
          .map((path) => {
            const pts = path.length === 1 ? [path[0], path[0]] : path;
            return pts.map((p, k) => `${n(p[0])} ${n(p[1])} ${k ? 'l' : 'm'}`).join('\n') + '\nS';
          })
          .join('\n')}`;
        dict = { Subtype: 'Ink', InkList: piece.paths.map((path) => path.flat()), BS: { W: STROKE } };
      }
      if (!dict || !rect) return;
      const annot = ctx.obj({
        Type: 'Annot',
        ...dict,
        Rect: rect,
        C: [r, g, b],
        F: a.kind === 'comment' && piece.show !== 'text' ? 28 : 4, // print (an icon also keeps its size and stays upright)
        T: text(options.author),
        Subj: text(subject),
        // The comment goes with the first piece; the others say they continue it.
        Contents: text(i === 0 ? a.comment : a.pieces.length > 1 ? '(…)' : ''),
        NM: text(`qipu-${a.id}-${i + 1}`),
        M: PDFString.of(pdfDate(a.createdAt)),
        CreationDate: PDFString.of(pdfDate(a.createdAt)),
        AP: { N: appearance(rect, ops, a.kind === 'highlight', dict.Subtype === 'FreeText') },
      });
      page.node.addAnnot(ctx.register(annot));
    });
  }
  return doc.save({ useObjectStreams: false });
}
