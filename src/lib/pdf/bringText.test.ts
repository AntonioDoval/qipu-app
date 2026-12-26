import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Item } from '@/data';
import { bringText, pagesOfTextCopy, textElsewhere } from './bringText';
import { plainTextCopy } from './process';

const data = { readTextCopy: vi.fn(), savePageTexts: vi.fn(), updateItem: vi.fn(async (id: string, patch: object) => ({ id, ...patch })) };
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
});
