import { describe, expect, it } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import { imageAsPdf, imageExtension, storedExtension } from './images';

// A 3×2 red PNG.
const PNG = Uint8Array.from(
  atob('iVBORw0KGgoAAAANSUhEUgAAAAMAAAACCAIAAAASFvFNAAAAEklEQVR4nGP4z8DAwMDAAMEAAAz/AQAE5XiCAAAAAElFTkSuQmCC'),
  (c) => c.charCodeAt(0),
);

describe('images', () => {
  it('takes JPG, PNG and WebP (by type or name), not HEIC or PDF', () => {
    expect(imageExtension({ name: 'a.JPEG' })).toBe('jpg');
    expect(imageExtension({ name: 'foto', type: 'image/png' })).toBe('png');
    expect(imageExtension({ name: 'x.webp' })).toBe('webp');
    expect(imageExtension({ name: 'IMG_1.HEIC', type: 'image/heic' })).toBeNull();
    expect(imageExtension({ name: 'a.pdf', type: 'application/pdf' })).toBeNull();
  });

  it('keeps an image’s own extension when its file is renamed', () => {
    expect(storedExtension({ contentSource: 'drive_image', drive: { fileName: 'Feria_2026.png' } })).toBe('png');
    expect(storedExtension({ contentSource: 'drive_image', drive: { fileName: null } })).toBe('jpg');
    expect(storedExtension({ contentSource: 'drive_pdf', drive: { fileName: 'Mayer_2002.pdf' } })).toBe('pdf');
  });

  it('wraps an image in a one-page PDF of its own size (one point per pixel)', async () => {
    const pdf = await imageAsPdf(new Blob([PNG], { type: 'image/png' }), 'feria.png');
    const doc = await PDFDocument.load(pdf);
    expect(doc.getPageCount()).toBe(1);
    expect(doc.getPage(0).getSize()).toEqual({ width: 3, height: 2 });
  });
});
