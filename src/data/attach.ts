// Attach PDF: giving a reference that has no file its PDF later (spec §6 Other, overview §4.3).
// The reference keeps its id, details, citekey, tags, projects, notes and citations; only its file
// is added. Built only from QipuData methods, so it works the same with every backend.

import { storedFileName } from '@/lib/fileName';
import type { ImageExtension } from '@/lib/images';
import { cleanDoi, isbn13 } from '@/lib/lookup/identify';
import type { QipuData } from './repository';
import type { DriveFile, Item } from './types';

/** Items that can be given a PDF: references and sources with no file and no pasted text. */
export function canAttachPdf(item: Item): boolean {
  return item.kind !== 'note' && !item.drive && item.contentSource !== 'pasted' && !item.deletedAt;
}

/**
 * Items that can be given an image instead of a PDF (spec §11): a social media post (its
 * screenshot) or an Image source, with no file yet.
 */
export function canAttachImage(item: Item): boolean {
  return canAttachPdf(item) && item.kind === 'source' && (item.type === 'post' || item.type === 'image');
}

/** The PDF's name in the Qipu folder, from the reference's details ("Mayer_2002.pdf"). */
export function attachedPdfName(item: Item) {
  return storedFileName({ kind: item.kind, title: item.title, csl: item.csl, year: item.year, citekey: item.citekey }, 'pdf');
}

/** What tells that a PDF seems to be another work: its DOI or ISBN, when none of them is the reference's. */
export interface PdfMismatch {
  doi?: { pdf: string; reference: string };
  isbn?: { pdf: string; reference: string };
}

/** Compare the DOIs / ISBNs found on the PDF's first pages with the reference's. Null when nothing disagrees. */
export function pdfMismatch(item: Pick<Item, 'csl'>, found: { dois: string[]; isbns: string[] }): PdfMismatch | null {
  const out: PdfMismatch = {};
  const refDoi = item.csl.DOI ? (cleanDoi(item.csl.DOI) ?? item.csl.DOI.trim()) : '';
  if (refDoi && found.dois.length && !found.dois.some((d) => d.toLowerCase() === refDoi.toLowerCase())) {
    out.doi = { pdf: found.dois[0], reference: refDoi };
  }
  const refIsbns = (item.csl.ISBN ?? '')
    .split(/[,;]|\s{2,}/)
    .map((x) => x.trim())
    .filter(Boolean);
  if (refIsbns.length && found.isbns.length) {
    const mine = new Set(refIsbns.map(isbn13));
    if (!found.isbns.some((x) => mine.has(isbn13(x)))) out.isbn = { pdf: found.isbns[0], reference: refIsbns[0] };
  }
  return out.doi || out.isbn ? out : null;
}

/** An attached image's name in the Qipu folder, from the item's details ("Gates_2020.png"). */
export function attachedImageName(item: Item, extension: ImageExtension) {
  return storedFileName({ kind: item.kind, title: item.title, csl: item.csl, year: item.year, citekey: item.citekey }, extension);
}

/** The image is stored in the Qipu folder (`drive`): label it as this item's file and make it the item's file. */
export async function attachStoredImage(data: QipuData, item: Item, drive: DriveFile, extension: ImageExtension, size: { width: number; height: number } | null): Promise<Item> {
  await data.labelStoredFile(drive.fileId, 'pdf', item.id).catch(() => undefined);
  return data.updateItem(item.id, {
    contentSource: 'drive_image',
    drive,
    metadata: { ...item.metadata, ...(size ? { image: size } : {}), fileNamePlain: attachedImageName(item, extension).plain },
  });
}

/**
 * The PDF is already stored in the Qipu folder (`drive`): label it as this item's PDF and make it the
 * item's file. Nothing else about the item changes (`metadata` adds keys, e.g. the Google Doc it came from).
 */
export async function attachStoredPdf(data: QipuData, item: Item, drive: DriveFile, metadata: Record<string, unknown> = {}): Promise<Item> {
  await data.labelStoredFile(drive.fileId, 'pdf', item.id).catch(() => undefined);
  return data.updateItem(item.id, {
    contentSource: 'drive_pdf',
    drive,
    metadata: { ...item.metadata, ...metadata, fileNamePlain: attachedPdfName(item).plain },
  });
}
