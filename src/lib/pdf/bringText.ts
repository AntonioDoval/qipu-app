// The text of a PDF that was already read on another device (one library on every device,
// docs/browser-data-plan.md). It doesn't travel with the library, but Qipu left a plain-text copy of
// it in Drive (./process.ts), far smaller than the PDF: this device takes it from there.

import { getData, type DriveFile, type Item } from '@/data';
import { DriveNotConnectedError } from '@/lib/google/driveAuth';

/** The pages in a plain-text copy (see plainTextCopy in ./process.ts); null when it isn't one. */
export function pagesOfTextCopy(copy: string): string[] | null {
  const pages: string[][] = [];
  for (const line of copy.replace(/\r\n/g, '\n').split('\n')) {
    // Only the next page starts one: the same mark inside the text of a page is text.
    if (line.trim() === `— p. ${pages.length + 1} —`) pages.push([]);
    else pages[pages.length - 1]?.push(line);
  }
  return pages.length ? pages.map((lines) => lines.join('\n').trim()) : null;
}

/** Its text is in Drive, but not on this device. */
export const textElsewhere = (item: Item): boolean => item.contentSource === 'drive_pdf' && !!item.drive && (item.pageCount ?? null) === null && !!item.metadata.plainText;

/**
 * Bring it. `pdf`: the file, when it is open anyway, for one without a copy (a scan has no text, and
 * then this device remembers it). Null when there is nowhere to take it from: "Process" reads it.
 * Nothing here is a change for the other devices.
 */
export async function bringText(item: Item, pdf?: Blob): Promise<Item | null> {
  const data = getData();
  if (!item.drive || !(item.metadata.plainText || item.metadata.detected)) return null;
  let pages: string[] | null = null;
  let pageCount = 0;
  if (item.metadata.plainText) {
    try {
      pages = pagesOfTextCopy(await data.readTextCopy(item.metadata.plainText as DriveFile));
      pageCount = pages?.length ?? 0;
    } catch (e) {
      if (e instanceof DriveNotConnectedError) throw e;
      // Removed from Drive, or no connection: the PDF itself, if it is here.
    }
  }
  if (!pages) {
    if (!pdf) return null;
    const { extractPdf } = await import('./extract');
    const read = await extractPdf(pdf);
    pages = read.hasTextLayer ? read.pages : [];
    pageCount = read.pageCount;
  }
  if (pages.length) await data.savePageTexts(item.id, pages);
  return data.updateItem(item.id, { pageCount, hasTextLayer: pages.length > 0 });
}

/** Phones and tablets have less room, and often a paid connection: only the PDFs opened on them (decided 2026-12-26). */
export const bringsEveryText = (agent: string, touch = 0): boolean => !/iPhone|iPad|Android/.test(agent) && !(/Macintosh/.test(agent) && touch > 1);

/** Read at the same time; and shown together, so a large library isn't drawn again for each one. */
const AT_ONCE = 4;

/**
 * A computer: the texts of all these PDFs, a few at a time. `tried` remembers the ones without a copy
 * to take it from, which are left to "Process": nothing as large as a PDF is downloaded without asking.
 */
export async function bringTexts(items: Item[], tried: Set<string>, show: (items: Item[]) => void, stop: () => boolean): Promise<void> {
  for (let i = 0; i < items.length && !stop(); i += AT_ONCE) {
    const brought = await Promise.all(
      items.slice(i, i + AT_ONCE).map(async (item) => {
        tried.add(item.id);
        // Another tab may have brought it meanwhile.
        const now = await getData().getItem(item.id);
        return !now || !textElsewhere(now) ? now : bringText(now);
      }),
    );
    show(brought.filter((b) => b !== null));
  }
}
