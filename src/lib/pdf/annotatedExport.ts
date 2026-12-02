// "Download annotated PDF" (spec §6): a copy of the PDF with Qipu's annotations written as
// standard, editable PDF annotations — Highlight, Square, Circle, Polygon (star), Ink (pen) —
// in their exact colors, each with its own appearance (so every viewer shows it the same).
// The color's name goes in the annotation's Subject; notes and tags go in its comment (Contents).
// Runs in the browser; the original file is never changed.

import type { PDFContext, PDFRef } from 'pdf-lib';
import { starPoints, type Point, type Rect } from '@/components/reader/geometry';

export interface ExportAnnotation {
  id: string;
  kind: 'highlight' | 'square' | 'circle' | 'star' | 'ink';
  /** The color's hex value, e.g. "#F0E442". */
  color: string;
  /** "Key argument" — optional name of the color. */
  colorName: string | null;
  /** Pieces: one for most annotations, several for a continued highlight. */
  pieces: { page: number; rects?: Rect[]; box?: Rect; paths?: Point[][] }[];
  /** What goes in the comment: notes attached to it, its tags. */
  comment: string;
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

export async function annotatedPdf(original: Uint8Array, annotations: ExportAnnotation[], options: { author: string }): Promise<Uint8Array> {
  const { PDFDocument, PDFHexString, PDFString } = await import('pdf-lib');
  const doc = await PDFDocument.load(original, { ignoreEncryption: true, updateMetadata: false });
  const pages = doc.getPages();
  const ctx: PDFContext = doc.context;
  const text = (s: string) => PDFHexString.fromText(s);

  /** The annotation's look: a small drawing (Form XObject) in page coordinates. */
  const appearance = (rect: Rect, ops: string, multiply: boolean): PDFRef => {
    const resources = multiply ? { ExtGState: { GS0: { Type: 'ExtGState', BM: 'Multiply', ca: HIGHLIGHT_OPACITY, CA: HIGHLIGHT_OPACITY } } } : {};
    const stream = ctx.stream(ops, { Type: 'XObject', Subtype: 'Form', BBox: rect, Resources: resources });
    return ctx.register(stream);
  };

  for (const a of annotations) {
    const [r, g, b] = hexToRgb(a.color);
    const subject = a.colorName || (a.kind === 'highlight' ? 'Highlight' : a.kind);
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
        F: 4, // print
        T: text(options.author),
        Subj: text(subject),
        // The comment goes with the first piece; the others say they continue it.
        Contents: text(i === 0 ? a.comment : a.pieces.length > 1 ? '(…)' : ''),
        NM: text(`qipu-${a.id}-${i + 1}`),
        M: PDFString.of(pdfDate(a.createdAt)),
        CreationDate: PDFString.of(pdfDate(a.createdAt)),
        AP: { N: appearance(rect, ops, a.kind === 'highlight') },
      });
      page.node.addAnnot(ctx.register(annot));
    });
  }
  return doc.save({ useObjectStreams: false });
}
