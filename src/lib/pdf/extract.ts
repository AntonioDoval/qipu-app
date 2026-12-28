// Reading a PDF in the browser (step 4, part 3): text per page, page count, whether it is a scan,
// identifiers (DOI, ISBN) and a title guess for looking up its details. Uses pdf.js (Mozilla).

import { PDF_ASSETS, PDF_WORKER } from '@/lib/pdf/assets';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import type { TextItem, TextMarkedContent } from 'pdfjs-dist/types/src/display/api';
import { findDois, findIsbns } from './identifiers';
import { pageAnnotations, qipuWrittenIds, type FoundAnnotation, type RawAnnotation } from './pdfAnnotations';

export interface PdfExtraction {
  pageCount: number;
  /** Text of each page (index 0 = page 1). */
  pages: string[];
  /** False for scanned PDFs (images only, no text to search or highlight). */
  hasTextLayer: boolean;
  /** Title and author written in the PDF's own properties (often empty or wrong). */
  info: { title: string | null; author: string | null; keywords: string | null };
  dois: string[];
  isbns: string[];
  /** The largest text on page 1: usually the title. */
  titleGuess: string | null;
  /** Highlights, comments and drawings already in the PDF (made in other apps). */
  annotations: FoundAnnotation[];
  /** Other annotations in the PDF that are not brought in (stamps, lines…). */
  skippedAnnotations: number;
}

const isText = (item: TextItem | TextMarkedContent): item is TextItem => 'str' in item;

/** Page text in reading order, one line per PDF line. */
export function itemsToText(items: (TextItem | TextMarkedContent)[]): string {
  let out = '';
  for (const item of items) {
    if (!isText(item)) continue;
    out += item.str;
    if (item.hasEOL) out += '\n';
  }
  return out
    .split('\n')
    .map((line) => line.replace(/[ \t]+/g, ' ').trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** The largest text on the page (titles are set bigger than everything else). */
export function guessTitle(items: (TextItem | TextMarkedContent)[]): string | null {
  const texts = items.filter(isText).filter((i) => i.str.trim().length > 0);
  const size = (i: TextItem) => Math.abs(i.height) || Math.hypot(i.transform[2], i.transform[3]);
  // The large first letter of the text is not the title.
  const biggest = Math.max(0, ...texts.filter((i) => i.str.trim().length >= 3).map(size));
  if (biggest === 0) return null;
  const title = texts
    .filter((i) => size(i) >= biggest * 0.9 && size(i) <= biggest * 2)
    .map((i, n, all) => {
      // "M" + "é" + "XICO": pieces of a word, one right after the other.
      const last = all[n - 1];
      const joined = !!last && Math.abs(last.transform[5] - i.transform[5]) < 1 && Math.abs(i.transform[4] - last.transform[4] - last.width) < size(i) * 0.1;
      return (joined ? '' : ' ') + i.str;
    })
    .join('')
    // The marks of its footnotes.
    .replace(/\*+/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return title.length >= 3 ? title.slice(0, 300) : null;
}

export async function extractFromDocument(
  doc: PDFDocumentProxy,
  onProgress?: (done: number, total: number) => void,
): Promise<PdfExtraction> {
  const pageCount = doc.numPages;
  const pages: string[] = [];
  let titleGuess: string | null = null;
  const labels = await doc.getPageLabels().catch(() => null);
  const annotations: FoundAnnotation[] = [];
  let skippedAnnotations = 0;
  for (let n = 1; n <= pageCount; n++) {
    const page = await doc.getPage(n);
    const content = await page.getTextContent();
    pages.push(itemsToText(content.items));
    if (n === 1) titleGuess = guessTitle(content.items);
    const raw = (await page.getAnnotations().catch(() => [])) as RawAnnotation[];
    if (raw.length) {
      const got = pageAnnotations(raw, n, labels?.[n - 1] ?? null, content.items, page.view[2] - page.view[0]);
      annotations.push(...got.found);
      skippedAnnotations += got.skipped;
    }
    page.cleanup();
    onProgress?.(n, pageCount);
  }

  const totalChars = pages.reduce((s, p) => s + p.length, 0);
  // Identifiers live on the first pages (title page, copyright page) or, in some books, at the end.
  const front = [...pages.slice(0, 8), ...pages.slice(-2)].join('\n');
  const meta = await doc.getMetadata().catch(() => null);
  const info = (meta?.info ?? {}) as { Title?: string; Author?: string; Keywords?: string };

  return {
    pageCount,
    pages,
    hasTextLayer: totalChars >= Math.max(40, 25 * pageCount),
    info: { title: info.Title?.trim() || null, author: info.Author?.trim() || null, keywords: info.Keywords?.trim() || null },
    dois: findDois(front),
    isbns: findIsbns(front),
    titleGuess,
    annotations,
    skippedAnnotations,
  };
}

/** Read a PDF file in the browser. pdf.js does the heavy work in a background worker. */
export async function extractPdf(file: Blob, onProgress?: (done: number, total: number) => void): Promise<PdfExtraction> {
  const pdfjs = await import('pdfjs-dist');
  pdfjs.GlobalWorkerOptions.workerSrc = PDF_WORKER; // copied by scripts/copy-pdf-worker.mjs
  const bytes = new Uint8Array(await file.arrayBuffer());
  // pdf.js may take over the buffer it is given, so it gets a copy (the bytes are read again below).
  const task = pdfjs.getDocument({ data: bytes.slice(), ...PDF_ASSETS });
  try {
    const extraction = await extractFromDocument(await task.promise, onProgress);
    if (extraction.annotations.length) {
      // Annotations Qipu wrote itself (an "annotated" download) say which Qipu annotation they are.
      const written = await qipuWrittenIds(bytes).catch(() => new Map<string, string>());
      for (const a of extraction.annotations) {
        const id = written.get(a.ref.replace(/#note$/, ''));
        if (id) a.qipuId = id;
      }
    }
    return extraction;
  } finally {
    await task.destroy(); // frees the worker and memory (important for large books)
  }
}
