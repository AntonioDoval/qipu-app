// "Process" a PDF (step 4, part 3): read its text in the browser, store it per page for search,
// keep a plain-text copy in the user's Drive, and remember what was found (page count, DOI, ISBN,
// a title guess) for the automatic details of part 4.
// Nothing here is sent anywhere except the user's own database and Drive.

import { getData, type DriveFile, type Item } from '@/data';
import { extractPdf, type PdfExtraction } from './extract';
import { splitKeywords } from '@/lib/keywords';

/** What was found in the PDF, kept in item.metadata.detected. */
export interface DetectedDetails {
  dois: string[];
  isbns: string[];
  titleGuess: string | null;
  pdfTitle: string | null;
  pdfAuthor: string | null;
  pdfKeywords?: string | null;
  processedAt: string;
}

export type ProcessStage = 'reading' | 'saving';

/** The plain-text copy: one block per page, with a marker so pages can be found again. */
export function plainTextCopy(title: string, pages: string[]): string {
  const body = pages.map((text, i) => `— p. ${i + 1} —\n\n${text.trim()}`).join('\n\n');
  return `${title}\n\n${body}\n`;
}

/** File name for the copy: same as the PDF, ending in .txt. */
export function textCopyName(item: Item): string {
  const base = (item.drive?.fileName ?? item.title).replace(/\.pdf$/i, '').trim() || 'document';
  return `${base}.txt`;
}

export function isProcessed(item: Item): boolean {
  return item.pageCount !== null && item.pageCount !== undefined;
}

/**
 * Process one PDF item. `file` can be passed when it is already in memory (right after upload);
 * otherwise it is downloaded from Drive. Returns the updated item.
 * The plain-text copy is best effort: if Drive refuses it, the text is still saved for search
 * and `copyFailed` is true.
 */
export async function processPdf(
  item: Item,
  options: {
    file?: Blob;
    /** Already read (e.g. while matching an import): not read again. */
    extraction?: PdfExtraction;
    textFolderName: string;
    onProgress?: (stage: ProcessStage, done: number, total: number) => void;
  },
): Promise<{ item: Item; extraction: PdfExtraction; copyFailed: boolean }> {
  const data = getData();
  if (!item.drive) throw new Error('This item has no PDF.');
  const extraction =
    options.extraction ??
    (await extractPdf(options.file ?? (await data.readFile(item.drive)), (done, total) => options.onProgress?.('reading', done, total)));

  options.onProgress?.('saving', 0, 1);
  let plainText: DriveFile | null = null;
  let copyFailed = false;
  if (extraction.hasTextLayer) {
    await data.savePageTexts(item.id, extraction.pages);
    const previous = (item.metadata.plainText as DriveFile | undefined) ?? null;
    try {
      plainText = await data.storeTextCopy(plainTextCopy(item.title, extraction.pages), textCopyName(item), {
        folderName: options.textFolderName,
        itemId: item.id,
        replace: previous,
      });
    } catch {
      copyFailed = true;
      plainText = previous;
    }
  }

  const detected: DetectedDetails = {
    dois: extraction.dois,
    isbns: extraction.isbns,
    titleGuess: extraction.titleGuess,
    pdfTitle: extraction.info.title,
    pdfAuthor: extraction.info.author,
    pdfKeywords: extraction.info.keywords,
    processedAt: new Date().toISOString(),
  };
  const metadata: Record<string, unknown> = { ...item.metadata, detected };
  if (plainText) metadata.plainText = plainText;

  // The PDF's own keywords become the document keywords when it has none yet (never tags).
  const pdfKeywords = splitKeywords(extraction.info.keywords ?? '');
  const csl = !item.csl.keyword && pdfKeywords.length ? { ...item.csl, keyword: pdfKeywords.join(', ') } : undefined;

  const updated = await data.updateItem(item.id, {
    pageCount: extraction.pageCount,
    hasTextLayer: extraction.hasTextLayer,
    metadata,
    ...(csl ? { csl } : {}),
  });
  options.onProgress?.('saving', 1, 1);
  return { item: updated, extraction, copyFailed };
}
