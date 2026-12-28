import { beforeEach, describe, expect, it } from 'vitest';
import type { Item, QipuData } from '@/data';
import { createMemoryData } from '@/data/memory';
import { findItems } from './find';

describe('choosing an item for a PDF', () => {
  let data: QipuData;
  let items: Item[];
  beforeEach(async () => {
    data = createMemoryData();
    const add = (title: string, family: string, year: number) => data.createItem({ kind: 'bibliography', type: 'book', title, csl: { author: [{ family }], issued: { 'date-parts': [[year]] } } });
    const machos = await add('Machos que se la bancan', 'Palermo', 2015);
    const with_ = await add('Cadenas de oro negro', 'Palermo', 2012);
    await add('Culturas híbridas', 'García Canclini', 1990);
    const interview = await data.createItem({ kind: 'source', type: 'interview', title: 'Palermo, entrevista', csl: {} });
    items = [machos, { ...with_, drive: { fileId: 'f', fileName: 'x.pdf', fileSize: 1, sha256: null } }, ...(await data.listItems()).filter((i) => i.title.startsWith('Culturas')), interview];
  });

  it('finds by title, author and year, in any order and without accents; the ones with a file last', () => {
    expect(findItems(items, 'palermo', null).map((x) => [x.title, x.by, x.hasFile])).toEqual([
      ['Machos que se la bancan', 'Palermo, 2015', false],
      ['Cadenas de oro negro', 'Palermo, 2012', true],
    ]);
    expect(findItems(items, '1990 hibridas canclini', null).map((x) => x.title)).toEqual(['Culturas híbridas']);
    expect(findItems(items, 'palermo 1990', null)).toEqual([]);
  });
  it('suggests first what it may be, and never one with a file', () => {
    const titles = findItems(items, ' ', { type: 'book', title: 'Machos que se la bancan: masculinidad y disciplina', csl: {} }).map((x) => x.title);
    expect(titles).toEqual(['Machos que se la bancan', 'Culturas híbridas']);
  });
});
