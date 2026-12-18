import { describe, expect, it } from 'vitest';
import { attachStoredPdf, attachedPdfName, canAttachPdf, pdfMismatch } from './attach';
import { createMemoryData } from './memory';

describe('pdfMismatch', () => {
  it('is null when the PDF has the reference DOI, or shows none', () => {
    expect(pdfMismatch({ csl: { DOI: 'https://doi.org/10.1086/318444' } }, { dois: ['10.1086/318444', '10.1/x'], isbns: [] })).toBeNull();
    expect(pdfMismatch({ csl: { DOI: '10.1086/318444' } }, { dois: [], isbns: [] })).toBeNull();
    expect(pdfMismatch({ csl: {} }, { dois: ['10.1/x'], isbns: [] })).toBeNull();
  });
  it('tells a different DOI or ISBN', () => {
    expect(pdfMismatch({ csl: { DOI: '10.1086/318444' } }, { dois: ['10.2307/999'], isbns: [] })).toEqual({
      doi: { pdf: '10.2307/999', reference: '10.1086/318444' },
    });
    expect(pdfMismatch({ csl: { ISBN: '9780306406157' } }, { dois: [], isbns: ['9781234567897'] })?.isbn?.pdf).toBe('9781234567897');
  });
  it('takes an ISBN-10 and its ISBN-13 as the same book', () => {
    expect(pdfMismatch({ csl: { ISBN: '0306406152' } }, { dois: [], isbns: ['9780306406157'] })).toBeNull();
  });
});

describe('attachStoredPdf', () => {
  it('gives a reference its PDF and keeps everything else', async () => {
    const data = createMemoryData({ sample: false });
    await data.createStorageFolder('Qipu', null);
    const item = await data.createItem({
      kind: 'bibliography',
      type: 'book',
      title: 'Essai sur le don',
      csl: { author: [{ family: 'Mauss', given: 'Marcel' }], issued: { 'date-parts': [[1925]] }, DOI: '10.1/x' },
      metadata: { comment: 'keep me' },
    });
    expect(canAttachPdf(item)).toBe(true);
    const name = attachedPdfName(item).name;
    expect(name).toBe('Mauss_1925.pdf');
    const drive = await data.storeFile(new Blob(['%PDF']), name);
    const done = await attachStoredPdf(data, item, drive);
    expect(done.id).toBe(item.id);
    expect(done.contentSource).toBe('drive_pdf');
    expect(done.drive?.fileName).toBe('Mauss_1925.pdf');
    expect(done.citekey).toBe(item.citekey);
    expect(done.csl).toEqual(item.csl);
    expect(done.metadata.comment).toBe('keep me');
    expect(canAttachPdf(done)).toBe(false);
    expect((await data.listLabelledFiles()).find((f) => f.fileId === drive.fileId)?.itemId).toBe(item.id);
  });
});

describe('discardItems', () => {
  it('removes just these items and their files, leaving the rest', async () => {
    const data = createMemoryData({ sample: false });
    await data.createStorageFolder('Qipu', null);
    const drive = await data.storeFile(new Blob(['%PDF']), 'a.pdf');
    const a = await data.createItem({ kind: 'bibliography', type: 'book', title: 'A', contentSource: 'drive_pdf', drive });
    await data.labelStoredFile(drive.fileId, 'pdf', a.id);
    const b = await data.createItem({ kind: 'bibliography', type: 'book', title: 'B' });
    const other = await data.createItem({ kind: 'bibliography', type: 'book', title: 'Already in the trash' });
    await data.trashItems([other.id]);
    expect(await data.discardItems([a.id])).toEqual({ removed: 1, filesLeft: 0 });
    expect((await data.listItems()).map((i) => i.id)).toEqual([b.id]);
    expect((await data.listItems({ trash: true })).map((i) => i.id)).toEqual([other.id]);
    expect(await data.listLabelledFiles()).toEqual([]);
  });
});
