import { describe, expect, it } from 'vitest';
import { backupPlan, fingerprint, localStamp, noteDraft, noteFileName, noteMarkdown, pastedTextDraft, pastedTextMarkdown } from './markdownCopies';

const note = {
  id: '5c0e1d2a-0000-4000-8000-000000000001',
  title: 'Mauss 1925 p 17',
  body: '[[Essai sur le don]]\n\n> The gift is never free',
  createdAt: '2026-12-08T14:58:03Z',
  updatedAt: '2026-12-08T15:02:40Z',
  deletedAt: null,
};

describe('notes as Markdown files', () => {
  it('names files after the note, without characters file systems refuse', () => {
    expect(noteFileName('Mauss 1925 p 17', 'Sin título')).toBe('Mauss 1925 p 17.md');
    expect(noteFileName('Ayni / minga: ¿qué?', 'Sin título')).toBe('Ayni - minga- ¿qué-.md');
    expect(noteFileName('  ', 'Sin título')).toBe('Sin título.md');
    expect(noteFileName('.hidden', 'x')).toBe('hidden.md');
  });

  it('writes a minimal header, then the text exactly', () => {
    const md = noteMarkdown(note, []);
    expect(md).toBe(
      '---\n' +
        `qipu-id: ${note.id}\n` +
        `created: ${localStamp(note.createdAt)}\n` +
        `updated: ${localStamp(note.updatedAt)}\n` +
        '---\n\n' +
        '[[Essai sur le don]]\n\n> The gift is never free\n',
    );
    expect(localStamp(note.createdAt)).toMatch(/^\d{4}-\d\d-\d\dT\d\d:\d\d$/);
  });

  it('lists projects only when there are some, quoting names YAML would misread', () => {
    const md = noteMarkdown(note, ['Thesis', 'Seminar: Economic anthropology', 'yes']);
    expect(md).toContain('projects:\n  - "Seminar: Economic anthropology"\n  - Thesis\n  - "yes"\n---');
  });

  it('plans only what is missing or out of date', () => {
    const a = noteDraft(note, [], 'Sin título');
    const b = noteDraft({ ...note, id: 'n2', title: 'Otra', deletedAt: '2026-12-08T16:00:00Z' }, [], 'Sin título');
    const c = noteDraft({ ...note, id: 'n3', title: 'Tercera' }, [], 'Sin título');
    const file = (d: typeof a, over: object = {}) => ({ fileId: `f-${d.itemId}`, kind: d.kind, itemId: d.itemId, name: d.name, hash: d.hash, trashed: d.trashed, parents: [], ...over });
    const plan = backupPlan([a, b, c], [file(a), file(b, { trashed: false })]);
    expect(plan.map((p) => [p.draft.itemId, p.existing?.fileId ?? null])).toEqual([
      ['n2', 'f-n2'], // moved to the trash in Qipu
      ['n3', null], // no copy yet
    ]);
    expect(backupPlan([{ ...a, hash: fingerprint('changed') }], [file(a)])).toHaveLength(1);
  });
});

const pasted = {
  id: '7a1b2c3d-0000-4000-8000-000000000002',
  kind: 'source' as const,
  title: 'Diario de campo, feria dominical (marzo 2026)',
  body: 'Llegamos temprano.\r\nLa feria ya estaba armada.',
  csl: { author: [{ literal: 'A. D.' }], issued: { 'date-parts': [[2026, 3]] } },
  year: 2026,
  citekey: null,
  createdAt: '2026-03-14T10:00:00Z',
  updatedAt: '2026-03-15T09:30:00Z',
  deletedAt: null as string | null,
};

describe('pasted texts as Markdown files', () => {
  it('carries its details in the header, since they are not in its text', () => {
    const md = pastedTextMarkdown(pasted, { typeLabel: 'Diario de campo', tags: ['feria', 'andes/ayni'], projects: ['Thesis'] });
    expect(md).toBe(
      '---\n' +
        `qipu-id: ${pasted.id}\n` +
        'title: "Diario de campo, feria dominical (marzo 2026)"\n' +
        'type: Diario de campo\n' +
        'authors:\n  - A. D.\n' +
        'date: 2026-03\n' +
        `created: ${localStamp(pasted.createdAt)}\n` +
        `updated: ${localStamp(pasted.updatedAt)}\n` +
        'tags:\n  - "andes/ayni"\n  - feria\n' +
        'projects:\n  - Thesis\n' +
        '---\n\n' +
        'Llegamos temprano.\nLa feria ya estaba armada.\n',
    );
  });

  it('leaves out what is not set', () => {
    const md = pastedTextMarkdown({ ...pasted, csl: {}, body: 'x' }, { typeLabel: 'Entrevista', tags: [], projects: [] });
    expect(md).not.toMatch(/authors|date:|tags|projects/);
  });

  it('says which Google Doc a linked text came from', () => {
    const md = pastedTextMarkdown(
      { ...pasted, metadata: { googleDoc: { fileId: 'doc1', importedAt: '2026-12-01T10:00:00Z', modifiedTime: '2026-12-01T10:00:00Z' } } },
      { typeLabel: 'Documento', tags: [], projects: [] },
    );
    expect(md).toContain('google-doc: "https://docs.google.com/document/d/doc1/edit"\n');
  });

  it('is named like its PDF would be, and follows the item into the trash', () => {
    const d = pastedTextDraft(pasted, { typeLabel: 'Diario de campo', tags: [], projects: [] });
    expect(d).toMatchObject({ kind: 'text', itemId: pasted.id, name: 'Diario de campo, feria dominical (marzo 2026)_2026.md', trashed: false });
    expect(pastedTextDraft({ ...pasted, deletedAt: '2026-12-08T18:00:00Z' }, { typeLabel: 'x', tags: [], projects: [] }).trashed).toBe(true);
  });
});
