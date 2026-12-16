import { describe, expect, it } from 'vitest';
import { extractFromDocument } from './extract';
import { makePdf } from './testPdf';

async function load(data: Uint8Array) {
  // In tests (Node) pdf.js runs without a separate worker.
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  return pdfjs.getDocument({ data, useWorkerFetch: false }).promise;
}

describe('extractFromDocument (a real PDF)', () => {
  it('reads text per page, page count, identifiers and the title', async () => {
    const pdf = makePdf(
      [
        [
          { text: 'Reciprocity and Exchange', size: 24 },
          { text: 'in the Peruvian Andes', size: 24 },
          { text: 'Giorgio Alberti and Enrique Mayer', size: 12 },
          { text: 'doi:10.1086/318444.', size: 10 },
        ],
        [
          { text: 'Copyright 1974', size: 10 },
          { text: 'ISBN 978-0-520-07603-7', size: 10 },
        ],
      ],
      { title: 'Alberti_Mayer_1974_final_v2' },
    );
    const doc = await load(pdf);
    const progress: number[] = [];
    const result = await extractFromDocument(doc, (done) => progress.push(done));
    expect(result.pageCount).toBe(2);
    expect(result.pages[0]).toContain('Giorgio Alberti and Enrique Mayer');
    expect(result.pages[1]).toContain('Copyright 1974');
    expect(result.dois).toEqual(['10.1086/318444']);
    expect(result.isbns).toEqual(['9780520076037']);
    expect(result.titleGuess).toBe('Reciprocity and Exchange in the Peruvian Andes');
    expect(result.info.title).toBe('Alberti_Mayer_1974_final_v2');
    expect(result.hasTextLayer).toBe(true);
    expect(progress).toEqual([1, 2]);
  });

  it('marks a PDF without text as scanned', async () => {
    const doc = await load(makePdf([[], [], []]));
    const result = await extractFromDocument(doc);
    expect(result.pageCount).toBe(3);
    expect(result.hasTextLayer).toBe(false);
    expect(result.titleGuess).toBeNull();
  });
});
