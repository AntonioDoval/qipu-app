// A PDF that the browser extension fetched, for a reference that has none: stored in the Qipu folder,
// made the reference's file and read, like Attach PDF (components/upload/UploadProvider.tsx).

import { attachedPdfName, attachStoredPdf, canAttachPdf, pdfMismatch, StorageNotSetUpError, type Item, type QipuData } from '@/data';
import { DriveNotConnectedError } from '@/lib/google/driveAuth';
import { processPdf } from '@/lib/pdf/process';
import { isPdf } from './isPdf';
import type { PdfOutcome } from './protocol';

/** `onItem`: the item changed, so the library shows it. Never throws. */
export async function attachCaptured(data: QipuData, itemId: string, pdf: ArrayBuffer, textFolderName: string, onItem: (item: Item) => void): Promise<PdfOutcome> {
  const file = new Blob([pdf], { type: 'application/pdf' });
  if (!(await isPdf(file))) return { state: 'failed', why: 'error', error: `not a PDF (${pdf.byteLength} bytes)` };
  const item = await data.getItem(itemId).catch(() => null);
  if (!item || item.deletedAt) return { state: 'failed', why: 'gone' };
  if (item.drive) return { state: 'attached', other: false }; // handed over twice
  if (item.kind !== 'bibliography' || !canAttachPdf(item)) return { state: 'failed', why: 'gone' };

  let attached: Item;
  try {
    attached = await attachStoredPdf(data, item, await data.storeFile(file, attachedPdfName(item).name));
  } catch (e) {
    if (e instanceof DriveNotConnectedError || e instanceof StorageNotSetUpError) return { state: 'failed', why: 'drive' };
    return { state: 'failed', why: 'error', error: e instanceof Error ? e.message : String(e) };
  }
  onItem(attached);
  try {
    const read = await processPdf(attached, { file, textFolderName });
    onItem(read.item);
    return { state: 'attached', other: pdfMismatch(attached, read.extraction) !== null };
  } catch (e) {
    // It is safe in Drive: "Process" can be tried later in Qipu.
    console.error('Qipu: the PDF was attached, but could not be read.', e);
    return { state: 'attached', other: false };
  }
}
