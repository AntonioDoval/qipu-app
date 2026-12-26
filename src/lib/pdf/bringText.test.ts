import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Item } from '@/data';
import { DriveNotConnectedError } from '@/lib/google/driveAuth';
import { bringsEveryText, bringText, bringTexts, pagesOfTextCopy, textElsewhere } from './bringText';
import { plainTextCopy } from './process';

const data = { getItem: vi.fn(), readTextCopy: vi.fn(), savePageTexts: vi.fn(), updateItem: vi.fn(async (id: string, patch: object) => ({ id, ...patch })) };
vi.mock('@/data', () => ({ getData: () => data }));
beforeEach(() => vi.clearAllMocks());

const item = (over: object = {}) => ({ id: 'i', contentSource: 'drive_pdf', drive: { fileId: 'pdf' }, pageCount: null, metadata: { plainText: { fileId: 'txt' }, detected: {} }, ...over }) as unknown as Item;

describe('the text of a PDF read on another device', () => {
  it('its pages come out of the copy as they went in', () => {
    const pages = ['First\n\npage', '', 'It says:\n— p. 1 —\nand — p. 4 —', 'Last'];
    expect(pagesOfTextCopy(plainTextCopy('A title', pages))).toEqual(pages);
    expect(pagesOfTextCopy(plainTextCopy('A title', pages).replaceAll('\n', '\r\n'))).toEqual(pages);
    expect(pagesOfTextCopy('Something else')).toBeNull();
  });

  it('comes from the copy, without touching the rest of the item', async () => {
    data.readTextCopy.mockResolvedValue(plainTextCopy('T', ['one', 'two']));
    expect(await bringText(item())).toMatchObject({ pageCount: 2, hasTextLayer: true });
    expect(data.savePageTexts).toHaveBeenCalledWith('i', ['one', 'two']);
    expect(data.updateItem).toHaveBeenCalledWith('i', { pageCount: 2, hasTextLayer: true });
  });

  it('without a copy, nothing: "Process" reads the PDF', async () => {
    data.readTextCopy.mockRejectedValue(new Error('404'));
    expect(await bringText(item())).toBeNull();
    expect(await bringText(item({ metadata: {} }))).toBeNull();
    expect(data.savePageTexts).not.toHaveBeenCalled();
  });

  it('knows which are missing here', () => {
    expect([item(), item({ pageCount: 3 }), item({ metadata: { detected: {} } }), item({ contentSource: 'none', drive: null })].map(textElsewhere)).toEqual([true, false, false, false]);
  });

  it('a computer brings them all; a phone or a tablet does not', () => {
    const mac = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)';
    expect([bringsEveryText(mac), bringsEveryText('Mozilla/5.0 (Windows NT 10.0)')]).toEqual([true, true]);
    expect([bringsEveryText(mac, 5), bringsEveryText('Mozilla/5.0 (iPhone)'), bringsEveryText('Mozilla/5.0 (Linux; Android 16)')]).toEqual([false, false, false]);
  });

  it('all of them: one without a copy is left, one already here is only shown, no Drive stops it', async () => {
    const all = Array.from({ length: 6 }, (_, i) => item({ id: `${i}` }));
    data.getItem.mockImplementation(async (id: string) => (id === '5' ? item({ id, pageCount: 9 }) : item({ id, metadata: { plainText: { fileId: id } } })));
    data.readTextCopy.mockImplementation(async (f: { fileId: string }) => (f.fileId === '1' ? Promise.reject(new Error('404')) : plainTextCopy('T', ['one'])));
    const shown: string[] = [];
    const tried = new Set<string>();
    await bringTexts(all, tried, (items) => shown.push(...items.map((i) => i.id)), () => false);
    expect(shown).toEqual(['0', '2', '3', '4', '5']);
    expect([data.readTextCopy.mock.calls.length, tried.size]).toEqual([5, 6]);
    data.readTextCopy.mockRejectedValue(new DriveNotConnectedError());
    await expect(bringTexts(all, tried, () => undefined, () => false)).rejects.toBeInstanceOf(DriveNotConnectedError);
  });
});
