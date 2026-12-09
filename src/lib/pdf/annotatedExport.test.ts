import { describe, expect, it } from 'vitest';
import { annotatedPdf, hexToRgb, pdfDate, wrapWords, type ExportAnnotation } from './annotatedExport';
import { makePdf } from './testPdf';

const base = { colorName: null, comment: '', createdAt: '2026-12-02T10:00:00Z' };

describe('annotatedPdf', () => {
  it('writes standard annotations that a PDF reader finds again', async () => {
    const original = makePdf([[{ text: 'The gift is never free', size: 12 }], [{ text: 'Page two', size: 12 }]]);
    const annotations: ExportAnnotation[] = [
      { ...base, id: 'h1', kind: 'highlight', color: '#F0E442', colorName: 'Key argument', comment: 'My note #don', pieces: [{ page: 1, rects: [[72, 755, 200, 770]] }, { page: 2, rects: [[72, 755, 150, 770]] }] },
      { ...base, id: 's1', kind: 'square', color: '#56B4E9', pieces: [{ page: 1, box: [60, 600, 200, 700] }] },
      { ...base, id: 'c1', kind: 'circle', color: '#009E73', pieces: [{ page: 1, box: [300, 600, 400, 700] }] },
      { ...base, id: 't1', kind: 'star', color: '#CC79A7', pieces: [{ page: 1, box: [420, 600, 500, 680] }] },
      { ...base, id: 'i1', kind: 'ink', color: '#E69F00', pieces: [{ page: 1, paths: [[[100, 500], [150, 520], [200, 500]]] }] },
    ];
    const bytes = await annotatedPdf(original, annotations, { author: 'Qipu' });

    const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
    const doc = await pdfjs.getDocument({ data: bytes, useWorkerFetch: false }).promise;
    const one = await (await doc.getPage(1)).getAnnotations();
    const two = await (await doc.getPage(2)).getAnnotations();
    expect(one.map((a: { subtype: string }) => a.subtype).sort()).toEqual(['Circle', 'Highlight', 'Ink', 'Polygon', 'Square']);
    const hl = one.find((a: { subtype: string }) => a.subtype === 'Highlight');
    expect(hl.contentsObj.str).toBe('My note #don');
    expect([...hl.color]).toEqual([240, 228, 66]);
    expect(hl.hasAppearance).toBe(true);
    expect(two.map((a: { subtype: string; contentsObj: { str: string } }) => [a.subtype, a.contentsObj.str])).toEqual([['Highlight', '(…)']]);
    // The original text is still there.
    const text = await (await doc.getPage(1)).getTextContent();
    expect(text.items.map((i) => ('str' in i ? i.str : '')).join('')).toContain('The gift is never free');
  });

  it("writes the item's general comment as a sticky note at the top left of page 1", async () => {
    const original = makePdf([[{ text: 'Essai sur le don', size: 12 }]]);
    const bytes = await annotatedPdf(original, [], { author: 'Qipu', documentComment: 'Buenísima clasificación\nde plataformas' });
    const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
    const doc = await pdfjs.getDocument({ data: bytes, useWorkerFetch: false }).promise;
    const page = await doc.getPage(1);
    const [note] = (await page.getAnnotations()) as { subtype: string; contentsObj: { str: string }; rect: number[] }[];
    expect(note.subtype).toBe('Text');
    expect(note.contentsObj.str).toBe('Buenísima clasificación\nde plataformas');
    expect(note.rect[0]).toBeLessThan(40);
    expect(note.rect[3]).toBeGreaterThan(page.view[3] - 40);
  });

  it('writes comments as a text box or a sticky note', async () => {
    const original = makePdf([[{ text: 'Essai sur le don', size: 12 }]]);
    const annotations: ExportAnnotation[] = [
      { ...base, id: 'k1', kind: 'comment', color: '#56B4E9', comment: 'Compare with Malinowski — hau', words: 'Compare with Malinowski — hau', pieces: [{ page: 1, at: [72, 700], show: 'text' }] },
      { ...base, id: 'k2', kind: 'comment', color: '#E69F00', comment: 'Check the date #to-revisit', words: 'Check the date', pieces: [{ page: 1, at: [400, 700], show: 'icon' }] },
    ];
    const bytes = await annotatedPdf(original, annotations, { author: 'Qipu' });
    const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
    const doc = await pdfjs.getDocument({ data: bytes, useWorkerFetch: false }).promise;
    const list = await (await doc.getPage(1)).getAnnotations();
    type Found = { subtype: string; contentsObj: { str: string }; hasAppearance: boolean; rect: number[] };
    const byType: Record<string, Found> = Object.fromEntries((list as Found[]).map((a) => [a.subtype, a]));
    expect(Object.keys(byType).sort()).toEqual(['FreeText', 'Text']);
    expect(byType.FreeText.contentsObj.str).toBe('Compare with Malinowski — hau');
    expect(byType.FreeText.hasAppearance).toBe(true);
    // The box starts where the comment is placed (its top-left corner).
    expect(byType.FreeText.rect[0]).toBeCloseTo(72);
    expect(byType.FreeText.rect[3]).toBeCloseTo(700);
    expect(byType.Text.contentsObj.str).toBe('Check the date #to-revisit');
  });

  it('wraps the words of a comment to fit its box', () => {
    const width = (s: string) => s.length; // one unit per character
    expect(wrapWords('compare with Malinowski on the kula', width, 16)).toEqual(['compare with', 'Malinowski on', 'the kula']);
    expect(wrapWords('one\n\ntwo', width, 20)).toEqual(['one', '', 'two']);
    expect(wrapWords('reciprocidad', width, 5)).toEqual(['recip', 'rocid', 'ad']);
  });

  it('helpers', () => {
    expect(hexToRgb('#ffffff')).toEqual([1, 1, 1]);
    expect(pdfDate('2026-12-02T10:05:09Z')).toBe('D:20261202100509Z');
  });
});
