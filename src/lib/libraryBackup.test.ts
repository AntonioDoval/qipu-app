import { describe, expect, it } from 'vitest';
import type { Annotation, BackupFolder, Item, LibrarySnapshot } from '@/data/types';
import {
  backupDue,
  backupFiles,
  backupFolderName,
  backupsToTrash,
  backupToUpdate,
  BackupFormatError,
  emptySnapshot,
  nothingToRestore,
  parseBackup,
  restorePlan,
} from './libraryBackup';

const at = '2026-12-01T10:00:00.000Z';
function item(id: string, patch: Partial<Item> = {}): Item {
  return {
    id, kind: 'bibliography', type: 'book', title: `Title ${id}`, citekey: null, csl: { author: [{ family: 'Mauss' }] }, metadata: {}, body: null,
    contentSource: 'none', drive: null, pageCount: null, hasTextLayer: null, anchorItemId: null, year: 1925, datePrecision: 'year',
    creatorsText: 'Mauss', sortCreator: 'mauss', revision: 1, deletedAt: null, createdAt: at, updatedAt: at, ...patch,
  };
}
function annotation(id: string, itemId: string, patch: Partial<Annotation> = {}): Annotation {
  return { id, itemId, kind: 'highlight', color: 1, page: 1, position: null, quote: null, text: 'don', locator: 'p. 1', originalColor: null, pdfRef: null, deletedAt: null, createdAt: at, updatedAt: at, ...patch };
}
const lib = (patch: Partial<LibrarySnapshot>): LibrarySnapshot => ({ ...emptySnapshot(), ...patch });

describe('library backups', () => {
  it('writes three files and reads its own qipu.json back', () => {
    const library = lib({
      items: [item('a', { citekey: 'mauss1925' }), item('n', { kind: 'note', type: 'note', csl: {}, body: '# x' }), item('t', { deletedAt: at })],
      tags: [{ id: 'tg', path: 'don', color: null }],
      sourceTypes: ['Cuaderno'],
    });
    const files = backupFiles(library, new Date(at));
    expect(files.map((f) => f.name)).toEqual(['qipu.json', 'library.json', 'library.bib']);
    const back = parseBackup(files[0].content);
    expect(back.library).toEqual(library);
    expect(back.createdAt).toBe(at);
    // CSL-JSON and BibTeX: references only, not notes, not the trash.
    const csl = JSON.parse(files[1].content) as { id: string; title: string }[];
    expect(csl.map((c) => c.id)).toEqual(['mauss1925']);
    expect(files[2].content).toContain('@book{mauss1925');
  });

  it('refuses files that are not Qipu backups', () => {
    const code = (text: string) => {
      try {
        parseBackup(text);
        return 'ok';
      } catch (e) {
        return (e as BackupFormatError).code;
      }
    };
    expect(code('not json')).toBe('notJson');
    expect(code('[{"id":"x"}]')).toBe('notQipu');
    expect(code('{"format":"qipu-backup","version":99,"library":{}}')).toBe('tooNew');
    expect(code('{"format":"qipu-backup","version":1,"library":{"items":"x"}}')).toBe('notQipu');
    expect(parseBackup('{"format":"qipu-backup","version":1,"library":{}}').library.items).toEqual([]);
  });

  it('only brings up to date a backup from today made by this browser', () => {
    const now = new Date(2026, 11, 14, 18, 30);
    const made = (folderId: string, day: number): BackupFolder => ({ folderId, name: folderId, createdAt: new Date(2026, 11, day, 9).toISOString() });
    const existing = [made('other computer', 14), made('mine', 14), made('mine, old', 13)];
    expect(backupToUpdate(existing, 'mine', now)?.folderId).toBe('mine');
    expect(backupToUpdate(existing, 'mine, old', now)).toBeNull();
    expect(backupToUpdate(existing, null, now)).toBeNull(); // the browser's data was erased
  });

  it('names, schedules and prunes backups', () => {
    const d = new Date(2026, 11, 14, 9, 5);
    expect(backupFolderName(d)).toBe('2026-12-14 09.05');
    expect(backupFolderName(d, ['2026-12-14 09.05'])).toBe('2026-12-14 09.05 (2)');
    const folder = (createdAt: string, name = createdAt): BackupFolder => ({ folderId: name, name, createdAt });
    expect(backupDue(undefined, d)).toBe(true);
    expect(backupDue(folder(new Date(2026, 11, 14, 0, 1).toISOString()), d)).toBe(false);
    expect(backupDue(folder(new Date(2026, 11, 13, 23, 59).toISOString()), d)).toBe(true);
    const list = Array.from({ length: 16 }, (_, k) => folder(new Date(2026, 10, k + 1).toISOString(), `b${k + 1}`));
    expect(backupsToTrash(list).map((b) => b.name)).toEqual(['b2', 'b1']);
    expect(backupsToTrash(list.slice(0, 3))).toEqual([]);
  });

  it('restores only what is missing, with its ids, tags, projects and links', () => {
    const backup = lib({
      items: [
        item('a', { citekey: 'mauss1925', contentSource: 'drive_pdf', drive: { fileId: 'f1', fileName: 'a.pdf', fileSize: 1, sha256: null }, pageCount: 30, hasTextLayer: true }),
        item('b', { citekey: 'mauss1925b' }),
        item('n', { kind: 'note', type: 'note', csl: {}, title: 'Ideas', body: '[[Title a]] [@mauss1925, p. 3] @mauss1925b', anchorItemId: 'a' }),
      ],
      annotations: [annotation('x', 'a'), annotation('y', 'a', { pdfRef: '12R' })],
      tags: [{ id: 't1', path: 'don', color: '#fff' }, { id: 't2', path: 'Reciprocity', color: null }],
      itemTags: [{ itemId: 'a', tagId: 't1' }, { itemId: 'b', tagId: 't2' }],
      annotationTags: [{ annotationId: 'x', tagId: 't2' }],
      projects: [{ id: 'p2', parentId: 'p1', name: 'Ch. 2', description: null, color: '#a89b85', archived: false, createdAt: at, updatedAt: at }, { id: 'p1', parentId: null, name: 'Thesis', description: null, color: '#a89b85', archived: false, createdAt: at, updatedAt: at }],
      itemProjects: [{ itemId: 'a', projectId: 'p2' }],
      links: [{ fromItemId: 'n', toItemId: 'a', origin: 'text' }],
      noteAnnotations: [{ noteId: 'n', annotationId: 'x' }],
      sourceTypes: ['Cuaderno', 'Mapa'],
    });
    // Now: "b" still there (in the trash), a tag "reciprocity" made again under another id,
    // a different item now using citekey mauss1925, a note titled "Ideas".
    const current = lib({
      items: [item('b', { citekey: 'mauss1925b', deletedAt: at }), item('other', { citekey: 'mauss1925' }), item('n2', { kind: 'note', type: 'note', csl: {}, title: 'ideas' })],
      tags: [{ id: 'T2', path: 'reciprocity', color: null }],
      sourceTypes: ['cuaderno'],
    });
    const { records, counts } = restorePlan(backup, current);

    expect(records.items.map((i) => i.id)).toEqual(['a', 'n']);
    const a = records.items[0];
    expect(a.citekey).toBe('mauss1925c'); // taken: mauss1925 and mauss1925b
    expect(a.pageCount).toBeNull(); // to read its text again
    expect(records.items[1]).toMatchObject({ title: 'Ideas (1)', anchorItemId: 'a' });
    // The restored note cites the restored "a" under its new key; "b" kept its key.
    expect(records.items[1].body).toBe('[[Title a]] [@mauss1925c, p. 3] @mauss1925b');
    expect(records.tags.map((t) => t.id)).toEqual(['t1']);
    expect(records.itemTags).toEqual([{ itemId: 'a', tagId: 't1' }, { itemId: 'b', tagId: 'T2' }]);
    expect(records.annotationTags).toEqual([{ annotationId: 'x', tagId: 'T2' }]);
    expect(records.projects.map((p) => [p.id, p.parentId])).toEqual([['p1', null], ['p2', 'p1']]);
    expect(records.itemProjects).toEqual([{ itemId: 'a', projectId: 'p2' }]);
    expect(records.links).toEqual([{ fromItemId: 'n', toItemId: 'a', origin: 'text' }]);
    expect(records.noteAnnotations).toEqual([{ noteId: 'n', annotationId: 'x' }]);
    expect(records.sourceTypes).toEqual(['Mapa']);
    expect(counts).toEqual({ bibliography: 1, source: 0, note: 1, annotations: 2, tags: 1, projects: 2, alreadyThere: 2, pdfs: 1 });

    // Restoring the same backup again into the result adds nothing.
    const after = lib({
      ...current,
      items: [...current.items, ...records.items],
      annotations: records.annotations,
      tags: [...current.tags, ...records.tags],
      itemTags: records.itemTags,
      annotationTags: records.annotationTags,
      projects: records.projects,
      itemProjects: records.itemProjects,
      links: records.links,
      noteAnnotations: records.noteAnnotations,
      sourceTypes: [...current.sourceTypes, ...records.sourceTypes],
    });
    expect(nothingToRestore(restorePlan(backup, after))).toBe(true);
  });

  it('points to the item already holding the same PDF, and skips its annotations already brought in', () => {
    const pdf = { fileId: 'f1', fileName: 'a.pdf', fileSize: 1, sha256: null };
    const backup = lib({
      items: [item('a', { contentSource: 'drive_pdf', drive: pdf })],
      annotations: [annotation('x', 'a', { pdfRef: '12R' }), annotation('y', 'a')],
      noteAnnotations: [{ noteId: 'gone', annotationId: 'y' }],
    });
    const current = lib({ items: [item('A2', { contentSource: 'drive_pdf', drive: pdf })], annotations: [annotation('X2', 'A2', { pdfRef: '12R' })] });
    const { records } = restorePlan(backup, current);
    expect(records.items).toEqual([]);
    expect(records.annotations).toEqual([annotation('y', 'A2')]);
    expect(records.noteAnnotations).toEqual([]); // its note is in neither
  });
});
