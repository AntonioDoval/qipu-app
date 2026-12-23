// Image files as sources (spec §11, New kinds of sources, step 3). An image stays an image file in
// the person's Qipu folder, never altered. JPG, PNG and WebP for now (HEIC left out, decided
// 2026-12-18: browsers can't show it). To be shown and annotated, it is wrapped in memory in a
// one-page PDF the size of the image (`imageAsPdf`), which the reader opens like any PDF: one PDF
// point per image pixel, so annotations are in the image's own pixels (origin at the bottom left,
// as in a PDF page), and an annotated download can later put the image and its marks in one PDF.

import { IMAGE_PAPER } from './tokens';

/** The image types Qipu takes, by MIME type, with the extension their file gets. */
export const IMAGE_TYPES = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' } as const;
export type ImageExtension = (typeof IMAGE_TYPES)[keyof typeof IMAGE_TYPES];

/** The extension of an item's own file: "pdf", or an image's ("jpg"…), so renaming keeps it. */
export function storedExtension(item: { contentSource: string; drive: { fileName: string | null } | null }): 'pdf' | ImageExtension {
  if (item.contentSource !== 'drive_image') return 'pdf';
  return imageExtension({ name: item.drive?.fileName ?? '' }) ?? 'jpg';
}

/** What the file chooser offers (with the PDFs). */
export const IMAGE_ACCEPT = 'image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp';

/** The extension an image file keeps ("jpg", "png", "webp"), from its type or its name; null if it is not one Qipu takes. */
export function imageExtension(file: { name: string; type?: string }): ImageExtension | null {
  const byType = file.type ? IMAGE_TYPES[file.type.toLowerCase() as keyof typeof IMAGE_TYPES] : undefined;
  if (byType) return byType;
  const ext = file.name.toLowerCase().match(/\.([a-z0-9]+)$/)?.[1];
  if (ext === 'jpg' || ext === 'jpeg') return 'jpg';
  if (ext === 'png' || ext === 'webp') return ext;
  return null;
}

/**
 * An empty one-page PDF the size of an image (one point per pixel). The reader opens it to show an
 * image: the browser draws the picture itself over the page (PdfView's `picture`), and the reader's
 * tools and marks work on the page as on any PDF. (Drawing the picture inside the PDF left the page
 * blank in some browsers, 2026-12-18.)
 */
export async function blankPagePdf(width: number, height: number): Promise<Uint8Array> {
  const { PDFDocument } = await import('pdf-lib');
  const doc = await PDFDocument.create();
  doc.addPage([Math.max(1, width), Math.max(1, height)]);
  return doc.save();
}

/**
 * A one-page PDF showing this image at its own size (one point per pixel), made in the browser
 * and kept in memory only. The picture goes in as a JPEG, as in a scanned PDF (the kind of image
 * every PDF viewer draws): a JPG as it is; a PNG or WebP drawn by the browser on white (so any
 * transparency shows on white) and saved as a high-quality JPEG. It is used for the annotated
 * download (the picture with its marks); the file in Drive is never changed.
 */
export async function imageAsPdf(image: Blob, name: string): Promise<Uint8Array> {
  const { PDFDocument } = await import('pdf-lib');
  const doc = await PDFDocument.create();
  const ext = imageExtension({ name, type: image.type });
  const jpeg = ext === 'jpg' ? new Uint8Array(await image.arrayBuffer()) : await asJpeg(image);
  const embedded = await doc.embedJpg(jpeg);
  const page = doc.addPage([embedded.width, embedded.height]);
  page.drawImage(embedded, { x: 0, y: 0, width: embedded.width, height: embedded.height });
  doc.setTitle(name);
  return doc.save();
}

/** An image (any type the browser can show) as JPEG bytes, drawn on white. */
async function asJpeg(image: Blob): Promise<Uint8Array> {
  const bitmap = await createImageBitmap(image);
  const canvas = document.createElement('canvas');
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  const g = canvas.getContext('2d');
  if (g) {
    g.fillStyle = IMAGE_PAPER; // transparency shows on white, as on paper
    g.fillRect(0, 0, canvas.width, canvas.height);
    g.drawImage(bitmap, 0, 0);
  }
  bitmap.close();
  const jpg = await new Promise<Blob>((ok, fail) => canvas.toBlob((b) => (b ? ok(b) : fail(new Error('Could not read the image'))), 'image/jpeg', 0.92));
  return new Uint8Array(await jpg.arrayBuffer());
}

/**
 * An image as a picture for a Word document: JPG and PNG as they are, WebP drawn as PNG (Word
 * can't hold WebP), with its size in pixels.
 */
export async function imageForDocument(image: Blob, name: string): Promise<{ type: 'jpg' | 'png'; data: Uint8Array; width: number; height: number } | null> {
  const size = await imageSize(image);
  if (!size) return null;
  const ext = imageExtension({ name, type: image.type });
  if (ext === 'jpg' || ext === 'png') return { type: ext, data: new Uint8Array(await image.arrayBuffer()), ...size };
  return { type: 'png', data: await asPng(image), ...size };
}

/** An image (any type the browser can show) as PNG bytes, drawn on a canvas. */
async function asPng(image: Blob): Promise<Uint8Array> {
  const bitmap = await createImageBitmap(image);
  const canvas = document.createElement('canvas');
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  canvas.getContext('2d')?.drawImage(bitmap, 0, 0);
  const png = await new Promise<Blob>((ok, fail) => canvas.toBlob((b) => (b ? ok(b) : fail(new Error('Could not read the image'))), 'image/png'));
  return new Uint8Array(await png.arrayBuffer());
}

/** An image's size in pixels (read in the browser), or null if it can't be read. */
export async function imageSize(image: Blob): Promise<{ width: number; height: number } | null> {
  try {
    const bitmap = await createImageBitmap(image);
    const size = { width: bitmap.width, height: bitmap.height };
    bitmap.close();
    return size;
  } catch {
    return null;
  }
}

/** "Photo 2026-12-23 14.05.jpg": the name of a picture just taken with the phone's camera. */
export function photoFileName(word: string, file: { name: string; type?: string }, taken: Date): string {
  const two = (n: number) => String(n).padStart(2, '0');
  const when = `${taken.getFullYear()}-${two(taken.getMonth() + 1)}-${two(taken.getDate())} ${two(taken.getHours())}.${two(taken.getMinutes())}`;
  // A type Qipu can't take keeps its own ending, so the upload can say so.
  return `${word} ${when}.${imageExtension(file) ?? file.name.split('.').pop() ?? 'jpg'}`;
}
