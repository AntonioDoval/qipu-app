import { describe, expect, it } from 'vitest';
import { createMemoryData } from '@/data/memory';
import { parseBibtex } from './bibtex';
import { detailsFromFileName, guessFolderNames, labelToTag, projectResolver, runImport } from './run';

describe('runImport', () => {
  it('creates items, tags and stored PDFs named Author_Year', async () => {
    const data = createMemoryData({ sample: false });
    await data.createStorageFolder('Qipu', null);
    const { entries } = parseBibtex(`
      @article{A1, title={Reciprocidad}, author={Alberti, Giorgio and Mayer, Enrique}, year=1974, mendeley-tags={Tesis grado; andes/ayni}}
      @book{B1, title={The Articulated Peasant}, author={Mayer, Enrique}, year=2002}`);
    const pdf = new File(['%PDF-1.4'], 'Alberti and Mayer 1974 - Reciprocidad.pdf', { type: 'application/pdf' });
    const orphan = new File(['%PDF-1.4'], 'de la Cadena 2015 - earth beings.pdf', { type: 'application/pdf' });
    const seen: number[] = [];
    const report = await runImport(
      data,
      [
        { entry: entries[0], source: { kind: 'local', file: pdf, name: pdf.name } },
        { entry: entries[1], source: null },
        { entry: null, source: { kind: 'local', file: orphan, name: orphan.name } },
      ],
      { onProgress: (done) => seen.push(done) },
    );
    expect(report.failed).toEqual([]);
    expect(report.created.map((i) => i.title)).toEqual(['Reciprocidad', 'The Articulated Peasant', 'Earth beings']);
    const [a, b, c] = report.created;
    expect(a.drive?.fileName).toBe('Alberti-Mayer_1974.pdf');
    expect(a.metadata).toMatchObject({ importKey: 'A1', originalFileName: pdf.name });
    expect(b.drive).toBeNull();
    expect(c.csl.author).toEqual([{ family: 'de la Cadena' }]);
    expect(c.drive?.fileName).toBe('de la Cadena_2015.pdf');
    const tags = await data.listTags();
    expect(tags.map((t) => t.path).sort()).toEqual(['Tesis_grado', 'andes/ayni']);
    expect(seen.at(-1)).toBe(3);
    // The PDFs' text is left to read in the background, the local files with their bytes.
    expect(report.toRead.map((r) => r.item.id)).toEqual([a.id, c.id]);
    expect(report.toRead[0].file).toBe(pdf);
  });

  it('can be stopped between items', async () => {
    const data = createMemoryData({ sample: false });
    const { entries } = parseBibtex('@book{x, title={One}} @book{y, title={Two}}');
    let calls = 0;
    const report = await runImport(data, entries.map((entry) => ({ entry, source: null })), { shouldStop: () => calls++ > 0 });
    expect(report.created).toHaveLength(1);
    expect(report.stopped).toBe(true);
  });
});

describe('helpers', () => {
  it('labelToTag', () => {
    expect(labelToTag(' Tesis grado ')).toBe('Tesis_grado');
    expect(labelToTag('Andes / ayni')).toBe('Andes/ayni');
    expect(labelToTag('  ')).toBeNull();
  });
  it('detailsFromFileName', () => {
    expect(detailsFromFileName('Mayer et al. 2002 - the articulated peasant.pdf')).toEqual({
      title: 'The articulated peasant',
      csl: { author: [{ family: 'Mayer' }], issued: { 'date-parts': [[2002]] } },
    });
    expect(detailsFromFileName('scan_0001.pdf')).toEqual({ title: 'scan 0001', csl: {} });
  });
});

describe('attaching a PDF to an item already in the library', () => {
  it('adds the PDF, creates nothing new', async () => {
    const data = createMemoryData({ sample: false });
    await data.createStorageFolder('Qipu', null);
    const existing = await data.createItem({ kind: 'bibliography', type: 'book', title: 'Old', csl: { author: [{ family: 'Murra' }], issued: { 'date-parts': [[1975]] } } });
    const pdf = new File(['%PDF'], 'Murra 1975 - x.pdf');
    const report = await runImport(data, [{ entry: null, source: { kind: 'local', file: pdf, name: pdf.name }, attachTo: existing }]);
    expect(report).toMatchObject({ created: [], attached: 1 });
    const after = await data.getItem(existing.id);
    expect(after?.drive?.fileName).toBe('Murra_1975.pdf');
    expect((await data.listItems()).length).toBe(1);
  });
});

describe('Paperpile JSON import', () => {
  it('folders become nested projects (reused), labels tags, date added kept', async () => {
    const { parsePaperpileJson } = await import('./paperpile');
    const { readFileSync } = await import('node:fs');
    const { join } = await import('node:path');
    const { entries } = parsePaperpileJson(readFileSync(join(__dirname, 'fixtures/paperpile-sample.json'), 'utf8'));
    const data = createMemoryData({ sample: false });
    const report = await runImport(data, entries.map((entry) => ({ entry, source: null })));
    expect(report.failed).toEqual([]);
    const projects = await data.listProjects();
    const top = projects.filter((p) => p.parentId === null).map((p) => p.name).sort();
    expect(top).toEqual(['Debates teóricos', 'Metodología DOC', '🍎 sem grado']);
    const unidad = projects.find((p) => p.name === 'Unidad tecnologias');
    expect(projects.find((p) => p.id === unidad?.parentId)?.name).toBe('🍎 sem grado');
    const morozov = report.created.find((i) => i.title.startsWith('Crítica'))!;
    const links = (await data.listItemProjects()).filter((l) => l.itemId === morozov.id);
    expect(links).toHaveLength(2);
    expect(report.created[0].createdAt).toBe(entries[0].addedAt);
    expect((await data.listTags()).map((t) => t.path)).toEqual(['teoría']);
  });
});

describe('folders with "/" in their name', () => {
  it('guesses: subfolder when the parent folder exists on its own', () => {
    expect([...guessFolderNames(['🍎 sem grado', '🍎 sem grado/Unidad tecnologias', 'Sem doc Palermo/Perelman'])]).toEqual(['Sem doc Palermo/Perelman']);
    // "z_Archivo/MELAT" itself is not listed, but "z_Archivo" is: still subfolders.
    expect([...guessFolderNames(['z_Archivo', 'z_Archivo/MELAT/Lecturas', 'z_Archivo/MELAT/Campo'])]).toEqual([]);
  });
  it('a name with "/" becomes one project', async () => {
    const data = createMemoryData({ sample: false });
    const project = projectResolver(data);
    await project('Sem doc Palermo/Perelman', true);
    await project('🍎 sem grado/Unidad tecnologias');
    const names = (await data.listProjects()).map((p) => p.name).sort();
    expect(names).toEqual(['Sem doc Palermo/Perelman', 'Unidad tecnologias', '🍎 sem grado']);
  });
});

describe('importing again a reference that is in the Trash', () => {
  it('restores the item instead of making a second one', async () => {
    const data = createMemoryData({ sample: false });
    await data.createStorageFolder('Qipu', null);
    const old = await data.createItem({ kind: 'bibliography', type: 'book', title: 'Méda', csl: { author: [{ family: 'Méda' }], issued: { 'date-parts': [[2007]] } } });
    await data.trashItems([old.id]);
    const report = await runImport(data, [{ entry: null, source: null, attachTo: old, restore: true }]);
    expect(report).toMatchObject({ created: [], attached: 0, restored: 1 });
    expect((await data.listItems()).map((i) => i.id)).toEqual([old.id]);
  });

  it('after Clear all data, gives restored items their tags and folders again', async () => {
    const data = createMemoryData({ sample: false });
    await data.createStorageFolder('Qipu', null);
    const { entries } = parseBibtex(`@book{M1, title={Méda}, author={Méda, D.}, year=2007, mendeley-tags={trabajo}}`);
    const entry = { ...entries[0], folders: ['z_Archivo/MELAT/Lecturas'] };
    const [item] = (await runImport(data, [{ entry, source: null }])).created;
    await data.addTagToItems([item.id], 'mine');
    const cleared = await data.clearLibrary();
    expect(cleared).toMatchObject({ items: 1, tags: 2 });
    expect(await data.listItems()).toEqual([]);
    expect(await data.listProjects()).toEqual([]);

    const trashed = (await data.listItems({ trash: true }))[0];
    const report = await runImport(data, [{ entry, source: null, attachTo: trashed, restore: true }], { folderNames: guessFolderNames(['z_Archivo', 'z_Archivo/MELAT/Lecturas']) });
    expect(report.restored).toBe(1);
    const tags = await data.listTags();
    expect((await data.listItemTags()).map((r) => tags.find((t) => t.id === r.tagId)?.path)).toEqual(['trabajo']);
    const projects = await data.listProjects();
    expect(projects.map((p) => p.name).sort()).toEqual(['Lecturas', 'MELAT', 'z_Archivo']);
    const lecturas = projects.find((p) => p.name === 'Lecturas')!;
    expect(projects.find((p) => p.id === lecturas.parentId)?.name).toBe('MELAT');
    expect((await data.listItemProjects()).map((r) => r.projectId)).toEqual([lecturas.id]);
  });
});

describe('plain-text copies', () => {
  it('never makes a second .txt for the same item', async () => {
    const data = createMemoryData({ sample: false });
    await data.createStorageFolder('Qipu', null);
    const first = await data.storeTextCopy('one', 'Méda_2007.txt', { folderName: 'textoplano', itemId: 'item-1' });
    // The item lost track of its copy (no `replace`): the labelled one is reused.
    const again = await data.storeTextCopy('two', 'Méda_2007b.txt', { folderName: 'textoplano', itemId: 'item-1' });
    expect(again.fileId).toBe(first.fileId);
    const other = await data.storeTextCopy('three', 'Méda_2007b.txt', { folderName: 'textoplano', itemId: 'item-2' });
    expect(other.fileId).not.toBe(first.fileId);
    expect((await data.listLabelledFiles()).filter((f) => f.label === 'plaintext')).toHaveLength(2);
  });
});

describe('several references at once', () => {
  it('never makes the same project twice, and keeps the order of the rows', async () => {
    const data = createMemoryData({ sample: false });
    const { entries } = parseBibtex(Array.from({ length: 9 }, (_, i) => `@book{k${i}, title={Book ${i}}}`).join('\n'));
    const rows = entries.map((entry) => ({ entry: { ...entry, folders: ['Tesis/Cap. 1'] }, source: null }));
    const report = await runImport(data, rows, { atOnce: 4 });
    expect(report.created.map((i) => i.title)).toEqual(entries.map((e) => e.title));
    expect((await data.listProjects()).map((p) => p.name).sort()).toEqual(['Cap. 1', 'Tesis']);
  });
});

describe('Paperpile comments and stars', () => {
  it('new references get their comment and a yellow "starred" tag', async () => {
    const { parsePaperpileJson, STARRED_TAG } = await import('./paperpile');
    const data = createMemoryData({ sample: false });
    const { entries } = parsePaperpileJson(JSON.stringify([{ _id: 'a', citekey: 'S2017', pubtype: 'PP_REPORT', title: 'Digital labour', note: 'Buenísima!!', starred: 1 }]));
    const report = await runImport(data, entries.map((entry) => ({ entry, source: null })));
    expect(report.created[0].csl.annote).toBe('Buenísima!!');
    const tag = (await data.listTags()).find((t) => t.path === STARRED_TAG);
    expect(tag?.color).toBe('#d9b545');
  });

  it('a reference already imported only gets what it lacks', async () => {
    const data = createMemoryData({ sample: false });
    const existing = await data.createItem({ kind: 'bibliography', type: 'report', title: 'Digital labour', csl: {} });
    await data.setTagColorByPath('starred', '#2f7470'); // the person's own color stays
    const report = await runImport(data, [{ entry: null, source: null, attachTo: existing, fill: { annote: 'Buenísima!!', tags: ['starred'] } }]);
    expect(report).toMatchObject({ created: [], attached: 0, filled: 1 });
    expect((await data.getItem(existing.id))?.csl.annote).toBe('Buenísima!!');
    const tags = await data.listTags();
    expect(tags.find((t) => t.path === 'starred')?.color).toBe('#2f7470');
    expect((await data.listItemTags()).filter((r) => r.itemId === existing.id)).toHaveLength(1);
    expect((await data.listItems()).length).toBe(1);
  });
});
