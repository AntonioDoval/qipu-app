import { describe, expect, it } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import { imageAsPdf, imageExtension, photoFileName, storedExtension } from './images';

// A 3×2 red JPG.
const JPG = Uint8Array.from(
  atob(
    '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAACAAMDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwDkKKKK8U/TD//Z',
  ),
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

  it('names a photo just taken by its moment, whatever the phone calls it', () => {
    const taken = new Date(2026, 2, 5, 9, 7);
    expect(photoFileName('Photo', { name: 'image.jpg', type: 'image/jpeg' }, taken)).toBe('Photo 2026-03-05 09.07.jpg');
    expect(photoFileName('Foto', { name: 'IMG_1.HEIC', type: 'image/heic' }, taken)).toBe('Foto 2026-03-05 09.07.HEIC');
  });

  it('keeps an image’s own extension when its file is renamed', () => {
    expect(storedExtension({ contentSource: 'drive_image', drive: { fileName: 'Feria_2026.png' } })).toBe('png');
    expect(storedExtension({ contentSource: 'drive_image', drive: { fileName: null } })).toBe('jpg');
    expect(storedExtension({ contentSource: 'drive_pdf', drive: { fileName: 'Mayer_2002.pdf' } })).toBe('pdf');
  });

  it('wraps an image in a one-page PDF of its own size (one point per pixel)', async () => {
    // A JPG goes in as it is (a PNG or WebP is first drawn as JPEG by the browser: tested in the app).
    const pdf = await imageAsPdf(new Blob([JPG], { type: 'image/jpeg' }), 'feria.jpg');
    const doc = await PDFDocument.load(pdf);
    expect(doc.getPageCount()).toBe(1);
    expect(doc.getPage(0).getSize()).toEqual({ width: 3, height: 2 });
  });
});
