import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createMemoryData } from '@/data/memory';
import type { Item, QipuData } from '@/data';
import { DriveNotConnectedError } from '@/lib/google/driveAuth';
import { attachCaptured } from './attachPdf';

// Reading the PDF is tested in lib/pdf; here, only what is done with it.
const read = vi.hoisted(() => ({ dois: [] as string[], isbns: [] as string[], fails: false }));
vi.mock('@/lib/pdf/process', () => ({
  processPdf: async (item: Item) => {
    if (read.fails) throw new Error('unreadable');
    return { item: { ...item, pageCount: 3 }, extraction: { dois: read.dois, isbns: read.isbns }, copyFailed: false };
  },
}));

const bytes = (text: string) => new TextEncoder().encode(text).buffer as ArrayBuffer;
const PDF = bytes('%PDF-1.7 …');

describe('a PDF from the extension', () => {
  let data: QipuData;
  let item: Item;
  let seen: Item[];
  const attach = (pdf = PDF, id = item.id) => attachCaptured(data, id, pdf, 'Text', (i) => void seen.push(i));
  beforeEach(async () => {
    Object.assign(read, { dois: [], isbns: [], fails: false });
    data = createMemoryData();
    await data.createStorageFolder('Qipu', null);
    item = await data.createItem({ kind: 'bibliography', type: 'article-journal', title: 'Machos', csl: { author: [{ family: 'Palermo' }], issued: { 'date-parts': [[2015]] }, DOI: '10.1/x' } });
    seen = [];
  });

  it('is stored, attached and read', async () => {
    expect(await attach()).toEqual({ state: 'attached', other: false });
    expect(await data.getItem(item.id)).toMatchObject({ contentSource: 'drive_pdf', citekey: item.citekey });
    expect(seen.map((i) => i.pageCount)).toEqual([null, 3]);
  });
  it('never takes the place of the one it has', async () => {
    await attach();
    const { drive } = (await data.getItem(item.id))!;
    expect(await attach()).toEqual({ state: 'attached', other: false });
    expect((await data.getItem(item.id))!.drive).toEqual(drive);
  });
  it('says when it seems to be another work', async () => {
    read.dois = ['10.9/other'];
    expect(await attach()).toEqual({ state: 'attached', other: true });
  });
  it('is kept in Drive when it can’t be read', async () => {
    read.fails = true;
    vi.spyOn(console, 'error').mockImplementationOnce(() => undefined);
    expect(await attach()).toEqual({ state: 'attached', other: false });
  });
  it('is refused when it is a page, or its reference is gone', async () => {
    expect(await attach(bytes('<html>Please sign in</html>'))).toMatchObject({ state: 'failed', why: 'error' });
    await data.trashItems([item.id]);
    expect(await attach()).toEqual({ state: 'failed', why: 'gone' });
    expect(await attach(PDF, 'nothing')).toEqual({ state: 'failed', why: 'gone' });
    expect(seen).toEqual([]);
  });
  it('waits for Google Drive', async () => {
    vi.spyOn(data, 'storeFile').mockRejectedValueOnce(new DriveNotConnectedError());
    expect(await attach()).toEqual({ state: 'failed', why: 'drive' });
  });
});
