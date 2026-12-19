// "+ Add → Source → Paste text" (overview §5): the pasted text becomes a PDF, which is then stored
// and read like any uploaded PDF. Runs in the browser; nothing is sent anywhere.
//
// The page: A4, generous margins, EB Garamond (open licence, embedded so every Spanish and
// Portuguese character is right, and only the letters used go in the file), the source's type,
// title, authors and date at the top of page 1, and page numbers from 1 at the foot (so the
// printed page is the PDF page). The text is read as Markdown, like the text reader does:
// headings, bold, italics, lists, quotes, tables and line breaks are kept.
// The text is real, selectable text (each line drawn with its spaces), so pdf.js finds it for
// highlighting and search.

import type { PDFDocument as PDFDocumentType, PDFFont, PDFPage, RGB } from 'pdf-lib';
import { markdownBlocks, type Block, type Inline } from '@/lib/markdownBlocks';
import { C } from '@/lib/tokens';
import { hexToRgb } from './annotatedExport';

export interface PastedPdfHeader {
  /** "Interview", "Field notes"… in the interface language. */
  type: string;
  title: string;
  /** Authors, or the interviewee's alias. */
  authors: string;
  date: string;
}

/** The four styles of the body font, as TrueType bytes. */
export interface PdfFonts {
  regular: Uint8Array;
  italic: Uint8Array;
  bold: Uint8Array;
  boldItalic: Uint8Array;
}

const FONT_FILES: Record<keyof PdfFonts, string> = {
  regular: 'EBGaramond-Regular.ttf',
  italic: 'EBGaramond-Italic.ttf',
  bold: 'EBGaramond-Bold.ttf',
  boldItalic: 'EBGaramond-BoldItalic.ttf',
};

/** In the browser: the fonts from /fonts/eb-garamond/ (fetched only when a text is pasted). */
export async function loadPdfFonts(): Promise<PdfFonts> {
  const entries = await Promise.all(
    (Object.keys(FONT_FILES) as (keyof PdfFonts)[]).map(async (k) => {
      const res = await fetch(`/fonts/eb-garamond/${FONT_FILES[k]}`);
      if (!res.ok) throw new Error(`Font ${FONT_FILES[k]}: ${res.status}`);
      return [k, new Uint8Array(await res.arrayBuffer())] as const;
    }),
  );
  return Object.fromEntries(entries) as unknown as PdfFonts;
}

// ── Page geometry (points; 1 cm ≈ 28.35 pt) ──
const A4 = { w: 595.28, h: 841.89 };
const MARGIN = { top: 76, bottom: 80, side: 74 };
const FOOTER_Y = 42;
const BODY = 11.5;
const LEADING = 1.42;
const PARA_GAP = 0.55; // of a line, between paragraphs
const INDENT = 20; // lists and quotes

type Style = 'regular' | 'italic' | 'bold' | 'boldItalic';
interface Run {
  text: string;
  style: Style;
  strike?: boolean;
}
/** A word, or a forced line break. Words keep the style runs they are made of. */
type Token = { t: 'word'; runs: Run[]; space: boolean } | { t: 'br' };

const styleOf = (bold: boolean, italic: boolean): Style => (bold ? (italic ? 'boldItalic' : 'bold') : italic ? 'italic' : 'regular');

/** Inline Markdown → styled runs. */
function runsOf(list: Inline[], bold = false, italic = false, strike = false, out: Run[] = []): Run[] {
  for (const x of list) {
    if (x.t === 'text' || x.t === 'code') out.push({ text: x.v, style: styleOf(bold, italic), strike });
    else if (x.t === 'br') out.push({ text: '\n', style: 'regular' });
    else if (x.t === 'strong') runsOf(x.c, true, italic, strike, out);
    else if (x.t === 'em') runsOf(x.c, bold, true, strike, out);
    else if (x.t === 'del') runsOf(x.c, bold, italic, true, out);
    else if (x.t === 'link') runsOf(x.c, bold, italic, strike, out);
    else if (x.t === 'img' && x.alt) out.push({ text: x.alt, style: styleOf(bold, italic), strike });
  }
  return out;
}

/** Runs → words (a word can mix styles, as in **neo**liberal) and line breaks. */
function tokens(runs: Run[]): Token[] {
  const out: Token[] = [];
  let current: Run[] = [];
  let spaceBefore = false;
  const flush = (spaceAfter: boolean) => {
    if (current.length) out.push({ t: 'word', runs: current, space: spaceBefore });
    current = [];
    spaceBefore = spaceAfter;
  };
  for (const run of runs) {
    if (run.text === '\n') {
      flush(false);
      out.push({ t: 'br' });
      continue;
    }
    const parts = run.text.split(/([ \t]+)/);
    for (const part of parts) {
      if (!part) continue;
      if (/^[ \t]+$/.test(part)) flush(true);
      else {
        const last = current[current.length - 1];
        if (last && last.style === run.style && last.strike === run.strike) last.text += part;
        else current.push({ ...run, text: part });
      }
    }
  }
  flush(false);
  return out;
}

interface Fonts {
  pdf: Record<Style, PDFFont>;
  /** Code points each style can draw. */
  has: Record<Style, (cp: number) => boolean>;
}

/** Characters the font has no letter for: from the regular style if it has it, otherwise "?". */
function drawable(fonts: Fonts, style: Style, text: string): Run[] {
  const out: Run[] = [];
  const push = (s: Style, ch: string) => {
    const last = out[out.length - 1];
    if (last && last.style === s) last.text += ch;
    else out.push({ text: ch, style: s });
  };
  for (const ch of text) {
    const cp = ch.codePointAt(0)!;
    if (fonts.has[style](cp)) push(style, ch);
    else if (fonts.has.regular(cp)) push('regular', ch);
    else push(style, '?');
  }
  return out;
}

class Writer {
  page!: PDFPage;
  y = 0;
  pageNo = 0;
  private ink: RGB;
  private grey: RGB;
  private rule: RGB;

  constructor(
    private doc: PDFDocumentType,
    private fonts: Fonts,
    private lib: typeof import('pdf-lib'),
  ) {
    const rgb = (hex: string) => lib.rgb(...hexToRgb(hex));
    this.ink = rgb(C.ink);
    this.grey = rgb(C.sage);
    this.rule = rgb(C.dust);
    this.newPage();
  }

  newPage() {
    this.page = this.doc.addPage([A4.w, A4.h]);
    this.pageNo += 1;
    this.y = A4.h - MARGIN.top;
  }

  /** Page numbers at the foot, drawn last so they come after the page's text when it is read. */
  numberPages() {
    const f = this.fonts.pdf.regular;
    const size = 9.5;
    this.doc.getPages().forEach((page, i) => {
      const n = String(i + 1);
      page.drawText(n, { x: (A4.w - f.widthOfTextAtSize(n, size)) / 2, y: FOOTER_Y, size, font: f, color: this.grey });
    });
  }

  /** Room for `h` more points on this page, or a new page. */
  ensure(h: number) {
    if (this.y - h < MARGIN.bottom) this.newPage();
  }

  gap(points: number) {
    this.y -= points;
  }

  width(runs: Run[], size: number) {
    let w = 0;
    for (const r of runs) for (const d of drawable(this.fonts, r.style, r.text)) w += this.fonts.pdf[d.style].widthOfTextAtSize(d.text, size);
    return w;
  }

  /** Lays out runs as a paragraph between x and x + maxWidth. `first` draws a marker (a list's "•"). */
  paragraph(runs: Run[], opts: { size?: number; x?: number; color?: 'ink' | 'grey'; marker?: string; bar?: boolean; leading?: number } = {}) {
    const size = opts.size ?? BODY;
    const x0 = MARGIN.side + (opts.x ?? 0);
    const maxW = A4.w - MARGIN.side - x0;
    const lineH = size * (opts.leading ?? LEADING);
    const space = this.fonts.pdf.regular.widthOfTextAtSize(' ', size);
    const color = opts.color === 'grey' ? this.grey : this.ink;

    // Break into lines.
    const lines: Run[][] = [];
    let line: Run[] = [];
    let lineW = 0;
    const add = (runs: Run[], withSpace: boolean) => {
      if (withSpace && line.length) {
        line.push({ text: ' ', style: 'regular' });
        lineW += space;
      }
      for (const r of runs) {
        const last = line[line.length - 1];
        if (last && last.style === r.style && !!last.strike === !!r.strike) last.text += r.text;
        else line.push({ ...r });
      }
      lineW += this.width(runs, size);
    };
    for (const tok of tokens(runs)) {
      if (tok.t === 'br') {
        lines.push(line);
        line = [];
        lineW = 0;
        continue;
      }
      const w = this.width(tok.runs, size);
      if (line.length && lineW + space + w > maxW) {
        lines.push(line);
        line = [];
        lineW = 0;
      }
      if (w > maxW) {
        // A word longer than the line (a URL): cut it letter by letter.
        for (const r of tok.runs)
          for (const ch of r.text) {
            const cw = this.width([{ ...r, text: ch }], size);
            if (lineW + cw > maxW && line.length) {
              lines.push(line);
              line = [];
              lineW = 0;
            }
            add([{ ...r, text: ch }], false);
          }
        continue;
      }
      add(tok.runs, tok.space && line.length > 0);
    }
    lines.push(line);

    lines.forEach((l, i) => {
      this.ensure(lineH);
      const baseline = this.y - size * 1.02;
      if (i === 0 && opts.marker) {
        const f = this.fonts.pdf.regular;
        this.page.drawText(opts.marker, { x: x0 - f.widthOfTextAtSize(opts.marker, size) - 6, y: baseline, size, font: f, color });
      }
      if (opts.bar) {
        this.page.drawLine({ start: { x: x0 - 12, y: this.y + 1 }, end: { x: x0 - 12, y: this.y - lineH + 1 }, thickness: 1.5, color: this.rule });
      }
      let x = x0;
      for (const r of l) {
        for (const d of drawable(this.fonts, r.style, r.text)) {
          const font = this.fonts.pdf[d.style];
          const w = font.widthOfTextAtSize(d.text, size);
          this.page.drawText(d.text, { x, y: baseline, size, font, color });
          if (r.strike) this.page.drawLine({ start: { x, y: baseline + size * 0.28 }, end: { x: x + w, y: baseline + size * 0.28 }, thickness: 0.6, color });
          x += w;
        }
      }
      this.y -= lineH;
    });
  }

  rule_(x = 0) {
    this.ensure(14);
    this.y -= 6;
    this.page.drawLine({ start: { x: MARGIN.side + x, y: this.y }, end: { x: A4.w - MARGIN.side, y: this.y }, thickness: 0.6, color: this.rule });
    this.y -= 8;
  }
}

const HEADING_SIZE = [17, 14.5, 13, 12, 11.5, 11.5];

function writeBlocks(w: Writer, blocks: Block[], x: number, inQuote: boolean) {
  blocks.forEach((b, i) => {
    const gap = i === 0 ? 0 : BODY * LEADING * PARA_GAP;
    switch (b.t) {
      case 'p':
        w.gap(gap);
        w.paragraph(runsOf(b.c), { x, bar: inQuote });
        break;
      case 'h': {
        const size = HEADING_SIZE[Math.min(b.level, 6) - 1];
        w.gap(i === 0 ? 0 : size * 0.9);
        w.ensure(size * LEADING * 3); // a heading is not left alone at the foot of a page
        w.paragraph(runsOf(b.c, true, b.level >= 4), { x, size, leading: 1.25 });
        w.gap(size * 0.25);
        break;
      }
      case 'quote':
        w.gap(gap);
        writeBlocks(w, b.c, x + INDENT, true);
        break;
      case 'list':
        w.gap(gap);
        b.items.forEach((item, k) => {
          if (k > 0) w.gap(BODY * 0.2);
          const marker = b.ordered ? `${b.start + k}.` : '•';
          const [first, ...rest] = item;
          if (first && first.t === 'p') {
            w.paragraph(runsOf(first.c), { x: x + INDENT, marker, bar: inQuote });
            writeBlocks(w, rest, x + INDENT, inQuote);
          } else {
            w.paragraph([{ text: '', style: 'regular' }], { x: x + INDENT, marker });
            writeBlocks(w, item, x + INDENT, inQuote);
          }
        });
        break;
      case 'code':
        w.gap(gap);
        w.paragraph([{ text: b.v, style: 'regular' }], { x: x + INDENT / 2, size: BODY - 1 });
        break;
      case 'hr':
        w.gap(gap);
        w.rule_(x);
        break;
      case 'table': {
        w.gap(gap);
        const row = (cells: Inline[][], bold: boolean) => {
          const runs: Run[] = [];
          cells.forEach((c, k) => {
            if (k > 0) runs.push({ text: ' · ', style: 'regular' });
            runs.push(...runsOf(c, bold));
          });
          w.paragraph(runs, { x });
        };
        row(b.head, true);
        for (const r of b.rows) row(r, false);
        break;
      }
    }
  });
}

/** Turns the text into PDF bytes (A4, embedded fonts, real text). */
export async function textToPdf(markdown: string, header: PastedPdfHeader, fontBytes: PdfFonts): Promise<Uint8Array> {
  const lib = await import('pdf-lib');
  const fontkit = (await import('@pdf-lib/fontkit')).default;
  const doc = await lib.PDFDocument.create();
  doc.registerFontkit(fontkit);
  // No ligatures: "fi" stays two letters, so search and copied text find it.
  const features = { liga: false, clig: false, dlig: false, hlig: false };
  const styles = Object.keys(FONT_FILES) as Style[];
  const pdf = {} as Record<Style, PDFFont>;
  const has = {} as Record<Style, (cp: number) => boolean>;
  for (const s of styles) {
    pdf[s] = await doc.embedFont(fontBytes[s], { subset: true, features });
    const parsed = fontkit.create(fontBytes[s] as unknown as Buffer);
    has[s] = (cp) => parsed.hasGlyphForCodePoint(cp);
  }
  const fonts: Fonts = { pdf, has };

  doc.setTitle(header.title, { showInWindowTitleBar: true });
  if (header.authors) doc.setAuthor(header.authors);
  doc.setCreator('Qipu');
  doc.setProducer('Qipu');

  const w = new Writer(doc, fonts, lib);
  // Header: type · title · authors and date · a rule.
  if (header.type) {
    w.paragraph([{ text: header.type.toLocaleUpperCase(), style: 'regular' }], { size: 9, color: 'grey' });
    w.gap(4);
  }
  w.paragraph([{ text: header.title, style: 'bold' }], { size: 20, leading: 1.2 });
  const byline = [header.authors, header.date].filter(Boolean).join(' · ');
  if (byline) {
    w.gap(3);
    w.paragraph([{ text: byline, style: 'regular' }], { size: 12, color: 'grey' });
  }
  w.gap(6);
  w.rule_();
  w.gap(8);

  const clean = markdown.replace(/\r\n?/g, '\n').replace(/\t/g, '    ');
  writeBlocks(w, markdownBlocks(clean), 0, false);
  w.numberPages();

  return doc.save();
}
