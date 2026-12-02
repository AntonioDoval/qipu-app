import { describe, expect, it } from 'vitest';
import { annotatedPdf, hexToRgb, pdfDate, type ExportAnnotation } from './annotatedExport';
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

  it('helpers', () => {
    expect(hexToRgb('#ffffff')).toEqual([1, 1, 1]);
    expect(pdfDate('2026-12-02T10:05:09Z')).toBe('D:20261202100509Z');
  });
});
