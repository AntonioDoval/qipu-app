import { describe, expect, it } from 'vitest';
import { citekeyFits, saveItemDetails } from './details';
import { createMemoryData } from './memory';

async function setup() {
  const data = createMemoryData({ sample: false });
  await data.createStorageFolder('Qipu', null);
  const drive = await data.storeFile(new Blob(['%PDF']), 'scan_0001.pdf');
  const item = await data.createItem({ kind: 'bibliography', type: 'document', title: 'scan 0001', contentSource: 'drive_pdf', drive });
  return { data, item };
}

describe('saveItemDetails', () => {
  it('sets details, a fitting citekey and renames the file', async () => {
    const { data, item } = await setup();
    expect(item.citekey).toBe('scannd');
    const { item: saved } = await saveItemDetails(data, item, {
      kind: 'bibliography',
      type: 'book',
      title: 'The Articulated Peasant',
      csl: { author: [{ family: 'Mayer', given: 'Enrique' }], issued: { 'date-parts': [[2002]] } },
      metadata: {},
    });
    expect(saved.title).toBe('The Articulated Peasant');
    expect(saved.citekey).toBe('mayer2002');
    expect(saved.year).toBe(2002);
    expect(saved.drive?.fileName).toBe('Mayer_2002.pdf');
    expect(saved.metadata.fileNamePlain).toBe('Mayer_2002.pdf');
  });

  it('second item with the same author and year gets the b letter in citekey and file name', async () => {
    const { data, item } = await setup();
    const csl = { author: [{ family: 'Peña' }], issued: { 'date-parts': [[2003]] } };
    await saveItemDetails(data, item, { kind: 'bibliography', type: 'book', title: 'Uno', csl, metadata: {} });
    const drive = await data.storeFile(new Blob(['%PDF']), 'b.pdf');
    const other = await data.createItem({ kind: 'bibliography', type: 'book', title: 'b', contentSource: 'drive_pdf', drive });
    const { item: saved } = await saveItemDetails(data, other, { kind: 'bibliography', type: 'book', title: 'Dos', csl, metadata: {} });
    expect(saved.citekey).toBe('pena2003b');
    expect(saved.drive?.fileName).toBe('Peña_2003b.pdf');
    expect(saved.metadata.fileNamePlain).toBe('Pena_2003b.pdf');
    // Saving again keeps the same citekey.
    const again = await saveItemDetails(data, saved, { kind: 'bibliography', type: 'book', title: 'Dos', csl, metadata: {} });
    expect(again.item.citekey).toBe('pena2003b');
  });

  it('turning it into a source gives it a source citekey and names the file title_year', async () => {
    const { data, item } = await setup();
    const { item: saved } = await saveItemDetails(data, item, {
      kind: 'source',
      type: 'interview',
      title: 'Entrevista a Doña R.',
      csl: { issued: { 'date-parts': [[2026, 3, 14]] } },
      metadata: { interviewee: 'Doña R.', empty: '' },
    });
    expect(saved.kind).toBe('source');
    expect(saved.citekey).toBe('entrevista2026');
    expect(saved.drive?.fileName).toBe('Entrevista a Doña R._2026.pdf');
    expect(saved.metadata.interviewee).toBe('Doña R.');
    expect('empty' in saved.metadata).toBe(false);
  });

  it('citekeyFits', () => {
    expect(citekeyFits('mayer2002', 'mayer2002')).toBe(true);
    expect(citekeyFits('mayer2002b', 'mayer2002')).toBe(true);
    expect(citekeyFits('mayer2002', 'mayer2003')).toBe(false);
    expect(citekeyFits('mayer20021', 'mayer2002')).toBe(false);
  });
});

describe('images', () => {
  it('renames an image keeping its extension, and notes that show it follow', async () => {
    const data = createMemoryData({ sample: false });
    await data.createStorageFolder('Qipu', null);
    const drive = await data.storeFile(new Blob(['png'], { type: 'image/png' }), 'IMG_0001.png');
    const image = await data.createItem({ kind: 'source', type: 'image', title: 'IMG 0001', contentSource: 'drive_image', drive });
    const note = await data.createItem({ kind: 'note', type: 'note', title: 'Feria', body: 'Mirá: ![foto](../IMG_0001.png)' });
    await data.saveNote(note.id, { title: 'Feria', body: 'Mirá: ![foto](../IMG_0001.png)' }, note.revision);
    const { item: saved } = await saveItemDetails(data, image, {
      kind: 'source',
      type: 'image',
      title: 'Feria de Huancayo',
      csl: { issued: { 'date-parts': [[2026]] } },
      metadata: {},
    });
    expect(saved.drive?.fileName).toBe('Feria de Huancayo_2026.png');
    expect((await data.getItem(note.id))?.body).toBe('Mirá: ![foto](../Feria%20de%20Huancayo_2026.png)');
  });
});

describe('deleteTag (sample library)', () => {
  it('removes the tag and sub-tags from items; notes keep the word', async () => {
    const data = createMemoryData({ sample: false });
    const book = await data.createItem({ kind: 'bibliography', type: 'book', title: 'B' });
    await data.setItemTags(book.id, ['andes/ayni', 'otro']);
    const note = await data.createItem({ kind: 'note', type: 'note', title: 'N', body: 'texto #andes y #otro' });
    await data.saveNote(note.id, { title: 'N', body: 'texto #andes y #otro' }, note.revision);
    await data.deleteTag('andes');
    expect((await data.listTags()).map((t) => t.path)).toEqual(['otro']);
    expect((await data.getItem(note.id))?.body).toBe('texto andes y #otro');
    const links = await data.listItemTags();
    expect(links.filter((l) => l.itemId === book.id)).toHaveLength(1);
  });
});
