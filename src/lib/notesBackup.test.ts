import { describe, expect, it } from 'vitest';
import { backupPlan, fingerprint, localStamp, noteDraft, noteFileName, noteMarkdown } from './notesBackup';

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
    const file = (d: typeof a, over: object = {}) => ({ fileId: `f-${d.noteId}`, noteId: d.noteId, name: d.name, hash: d.hash, trashed: d.trashed, parents: [], ...over });
    const plan = backupPlan([a, b, c], [file(a), file(b, { trashed: false })]);
    expect(plan.map((p) => [p.draft.noteId, p.existing?.fileId ?? null])).toEqual([
      ['n2', 'f-n2'], // moved to the trash in Qipu
      ['n3', null], // no copy yet
    ]);
    expect(backupPlan([{ ...a, hash: fingerprint('changed') }], [file(a)])).toHaveLength(1);
  });
});
