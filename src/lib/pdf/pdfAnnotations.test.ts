import { describe, expect, it } from 'vitest';
import { extractFromDocument } from './extract';
import { makePdf } from './testPdf';
import { qipuWrittenIds } from './pdfAnnotations';
import { annotatedPdf, type ExportAnnotation } from './annotatedExport';
import { HIGHLIGHT_DEFAULTS } from '@/lib/tokens';
import { closestSlot, defaultChoice, draftsFromPdf, familyOf, slotFor } from '@/lib/pdfColors';

async function load(data: Uint8Array) {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  return pdfjs.getDocument({ data: data.slice(), useWorkerFetch: false }).promise;
}

/** A one-page PDF with annotations made "in another app" (added with pdf-lib). */
async function annotatedInOtherApp(): Promise<Uint8Array> {
  const { PDFDocument, PDFName, PDFString } = await import('pdf-lib');
  const base = makePdf([
    [
      { text: 'The Kula is a form of exchange', size: 12 },
      { text: 'of extensive inter-tribal character', size: 12 },
    ],
  ]);
  const doc = await PDFDocument.load(base);
  const page = doc.getPages()[0];
  const ctx = doc.context;
  const add = (dict: Record<string, unknown>) => page.node.addAnnot(ctx.register(ctx.obj({ Type: 'Annot', ...dict })));
  // A yellow highlight over the first line (baseline y = 760), with a note.
  add({ Subtype: 'Highlight', Rect: [70, 755, 260, 772], QuadPoints: [70, 772, 260, 772, 70, 755, 260, 755], C: [1, 1, 0], Contents: PDFString.of('My note') });
  // A blue rectangle, a text box, and a stamp (not brought in).
  add({ Subtype: 'Square', Rect: [300, 600, 400, 700], C: [0, 0, 1] });
  add({ Subtype: 'FreeText', Rect: [72, 500, 250, 530], C: [1, 0, 0], Contents: PDFString.of('Compare with Mauss'), DA: PDFString.of('/Helv 10 Tf 0 g') });
  add({ Subtype: 'Stamp', Rect: [400, 100, 500, 150], Name: PDFName.of('Approved') });
  return doc.save();
}

describe('annotations already in a PDF', () => {
  it('finds highlights with their words, notes, shapes and text boxes', async () => {
    const result = await extractFromDocument(await load(await annotatedInOtherApp()));
    expect(result.skippedAnnotations).toBe(1);
    const [highlight, note, square, box] = result.annotations;
    expect(highlight).toMatchObject({ kind: 'highlight', color: '#ffff00', page: 1, locator: 'p. 1', text: 'The Kula is a form of exchange' });
    expect(highlight.quote).toMatchObject({ exact: 'The Kula is a form of exchange', start: 0 });
    expect(highlight.rects).toEqual([[70, 755, 260, 772]]);
    expect(note).toMatchObject({ kind: 'comment', ref: `${highlight.ref}#note`, text: 'My note', comment: { show: 'icon' } });
    expect(square).toMatchObject({ kind: 'square', color: '#0000ff', box: [300, 600, 400, 700] });
    expect(box).toMatchObject({ kind: 'comment', text: 'Compare with Mauss', comment: { at: [72, 530], show: 'text' } });
  });

  it('recognises annotations Qipu wrote itself, and the download replaces imported originals', async () => {
    const original = await annotatedInOtherApp();
    const found = (await extractFromDocument(await load(original))).annotations;
    const id = '0b9c3a52-6f0e-4d7e-9a51-3d2f1c0e8a11';
    const qipu: ExportAnnotation = {
      id,
      kind: 'highlight',
      color: '#E5484D',
      colorName: null,
      pieces: [{ page: 1, rects: [[70, 755, 260, 772]] }],
      comment: 'My note',
      replaces: found[0].ref,
      createdAt: '2026-12-09T00:00:00.000Z',
    };
    const out = await annotatedPdf(original, [qipu], { author: 'Qipu' });
    const doc = await load(out);
    const kinds = ((await (await doc.getPage(1)).getAnnotations()) as { subtype: string }[]).map((a) => a.subtype);
    // The original highlight is gone (replaced); the square, text box and stamp stay.
    expect(kinds.filter((k) => k === 'Highlight')).toHaveLength(1);
    expect(kinds).toEqual(expect.arrayContaining(['Square', 'FreeText', 'Stamp']));
    expect([...(await qipuWrittenIds(out)).values()]).toEqual([id]);
  });
});

describe('PDF colors → Qipu colors', () => {
  const palette = HIGHLIGHT_DEFAULTS.map((color) => ({ color, name: null }));

  it('sorts colors into families', () => {
    expect(['#ffff00', '#ff9900', '#ff0000', '#ff69b4', '#00cc00', '#0000ff', '#800080', '#808080', null].map(familyOf)).toEqual([
      'yellow', 'orange', 'red', 'pink', 'green', 'blue', 'purple', 'other', 'yellow',
    ]);
  });

  it('starts each family on the nearest of the default colors (yellow, red, blue, green, purple)', () => {
    const { slots } = defaultChoice(palette);
    expect(slots).toMatchObject({ yellow: 1, red: 2, blue: 3, green: 4, purple: 5, other: 'closest' });
    expect(closestSlot('#ffd700', palette)).toBe(1);
  });

  it('makes drafts: chosen slot, original color only when kept, Qipu-written ones skipped', () => {
    const choice = { ...defaultChoice(palette), mode: 'keep' as const };
    choice.slots.blue = 5;
    expect(slotFor('#0000ff', choice, palette)).toBe(5);
    const found = [
      { ref: '7R', kind: 'highlight' as const, color: '#0000ff', page: 2, locator: 'p. 2', rects: [[1, 2, 3, 4]] as [number, number, number, number][], text: 'x' },
      { ref: '8R', kind: 'highlight' as const, color: '#ffff00', page: 2, locator: 'p. 2', text: 'y', qipuId: 'still-here' },
    ];
    const drafts = draftsFromPdf('item', found, choice, palette, new Set(['still-here']));
    expect(drafts).toEqual([
      expect.objectContaining({ itemId: 'item', color: 5, originalColor: '#0000ff', pdfRef: '7R', position: { rects: [[1, 2, 3, 4]] } }),
    ]);
    expect(draftsFromPdf('item', found, { ...choice, mode: 'adjust' }, palette, new Set())[0].originalColor).toBeNull();
  });
});
