import { describe, expect, it } from 'vitest';
import {
  backupPlan,
  copyKey,
  fingerprint,
  libraryDraft,
  localStamp,
  noteDraft,
  noteFileName,
  noteMarkdown,
  pastedTextDraft,
  pastedTextMarkdown,
  referenceDraft,
  referenceMarkdown,
  type ReferenceCopyContext,
} from './markdownCopies';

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
    // Another device wrote it its own way: it stays while it doesn't change here.
    const theirs = file(a, { hash: 'theirs' });
    expect(backupPlan([a], [theirs])).toHaveLength(1);
    expect(backupPlan([a], [theirs], new Map([[copyKey(a), a.hash]]))).toEqual([]);
    expect(backupPlan([{ ...a, hash: 'new' }], [theirs], new Map([[copyKey(a), a.hash]]))).toHaveLength(1);
    expect(backupPlan([a], [], new Map([[copyKey(a), a.hash]]))).toHaveLength(1);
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

const work = {
  id: '9d8c7b6a-0000-4000-8000-000000000003',
  kind: 'bibliography' as const,
  type: 'article-journal',
  title: 'Essai sur le don',
  citekey: 'mauss1925',
  csl: {
    author: [{ family: 'Mauss', given: 'Marcel' }],
    issued: { 'date-parts': [[1925]] },
    'container-title': "L'Année sociologique",
    DOI: '10.1000/don',
    annote: 'Clave para el capítulo 2.',
  },
  deletedAt: null as string | null,
};

const mark = (over: Partial<ReferenceCopyContext['highlights'][number]['annotation']>) => ({
  id: 'a',
  kind: 'highlight' as const,
  page: 81,
  locator: null,
  text: 'Le don n’est jamais gratuit',
  quote: null,
  createdAt: '2026-12-01T10:00:00Z',
  ...over,
});

const refContext: ReferenceCopyContext = {
  typeLabel: 'Artículo de revista',
  tags: ['reciprocidad'],
  projects: ['Tesis'],
  reference: 'Mauss, M. (1925). Essai sur le don. *L’Année sociologique*.',
  highlights: [
    { annotation: mark({ id: 'b', page: 158, text: 'la triple obligation' }), color: 'Color 2', tags: [] },
    { annotation: mark({ id: 'a', locator: 'p. 81' }), color: 'Argumento clave', tags: ['don', 'economía moral'] },
    { annotation: mark({ id: 'c', kind: 'comment', page: 90, text: 'Comparar con Malinowski.' }), color: 'Color 1', tags: [] },
    { annotation: mark({ id: 'd', kind: 'square', text: null }), color: 'Color 3', tags: [] },
  ],
  notes: ['Ayni y don', 'Capítulo 2'],
  headings: { comment: 'Comentario', highlights: 'Resaltados', notes: 'Notas que la citan' },
};

describe('reference files', () => {
  it('holds the details, the reference, the comment, the highlights in reading order and the citing notes', () => {
    expect(referenceMarkdown(work, refContext)).toBe(
      '---\n' +
        `qipu-id: ${work.id}\n` +
        'citekey: mauss1925\n' +
        'title: Essai sur le don\n' +
        'type: Artículo de revista\n' +
        'authors:\n  - "Mauss, Marcel"\n' +
        'date: 1925\n' +
        'container: "L\'Année sociologique"\n' +
        'doi: "10.1000/don"\n' +
        'tags:\n  - reciprocidad\n' +
        'projects:\n  - Tesis\n' +
        '---\n\n' +
        '# Essai sur le don\n\n' +
        'Mauss, M. (1925). Essai sur le don. *L’Année sociologique*.\n\n' +
        '## Comentario\n\nClave para el capítulo 2.\n\n' +
        '## Resaltados\n\n' +
        '> Le don n’est jamais gratuit\n\n— p. 81 · Argumento clave · #don #economía_moral\n\n' +
        'Comparar con Malinowski.\n— p. 90 · Color 1\n\n' +
        '> la triple obligation\n\n— p. 158 · Color 2\n\n' +
        '## Notas que la citan\n\n- [[Ayni y don]]\n- [[Capítulo 2]]\n',
    );
  });

  it('quotes a post’s own words, before the comment', () => {
    const md = referenceMarkdown(
      { ...work, kind: 'source', type: 'post', csl: {}, metadata: { postText: 'Hoy en la feria\n\n#ayni 🙂' } },
      { ...refContext, tags: [], projects: [], reference: null, notes: [], highlights: [], headings: { ...refContext.headings, postText: 'Texto de la publicación' } },
    );
    expect(md).toContain('## Texto de la publicación\n\n> Hoy en la feria\n>\n> #ayni 🙂');
  });

  it('leaves out empty sections, and orders pasted-text highlights by their place in the text', () => {
    const md = referenceMarkdown(
      { ...work, csl: {} },
      {
        ...refContext,
        tags: [],
        projects: [],
        reference: null,
        notes: [],
        highlights: [
          { annotation: mark({ id: 'y', page: null, text: 'segundo', quote: { exact: 'segundo', prefix: '', suffix: '', start: 40 } }), color: 'Color 1', tags: [] },
          { annotation: mark({ id: 'x', page: null, text: 'primero', quote: { exact: 'primero', prefix: '', suffix: '', start: 3 } }), color: 'Color 1', tags: [] },
        ],
      },
    );
    expect(md).not.toMatch(/authors|tags|projects|Comentario|Notas que/);
    expect(md).toContain('# Essai sur le don\n\n## Resaltados\n\n> primero\n\n— Color 1\n\n> segundo\n\n— Color 1\n');
  });

  it('is named after the citekey and follows the work into the trash', () => {
    expect(referenceDraft(work, refContext)).toMatchObject({ kind: 'reference', itemId: work.id, name: '@mauss1925.md', trashed: false });
    expect(referenceDraft({ ...work, deletedAt: '2026-12-08T18:00:00Z' }, refContext).trashed).toBe(true);
  });

  it('does not mix up a pasted text’s copy with its reference file', () => {
    const text = pastedTextDraft(pasted, { typeLabel: 'Diario de campo', tags: [], projects: [] });
    const ref = referenceDraft({ ...work, id: pasted.id }, refContext);
    const file = { fileId: 'f-text', kind: text.kind, itemId: text.itemId, name: text.name, hash: text.hash, trashed: false, parents: [] };
    expect(backupPlan([text, ref], [file]).map((p) => [p.draft.kind, p.existing])).toEqual([['reference', null]]);
  });
});

describe('library.json', () => {
  it('lists every reference and source not in the trash as CSL-JSON, by citekey', () => {
    const d = libraryDraft([
      { ...work },
      { ...work, id: 'n', kind: 'note' as const, type: 'note', citekey: null },
      { ...work, id: 't', citekey: 'gone2020', deletedAt: '2026-12-01T00:00:00Z' },
      { ...work, id: 's', kind: 'source' as const, type: 'interview', title: 'Entrevista', citekey: 'donar2026', csl: {} },
    ]);
    expect(d).toMatchObject({ kind: 'library', itemId: 'library', name: 'library.json', trashed: false });
    const list = JSON.parse(d.content) as { id: string; type: string; title: string }[];
    expect(list.map((i) => [i.id, i.type, i.title])).toEqual([
      ['donar2026', 'interview', 'Entrevista'],
      ['mauss1925', 'article-journal', 'Essai sur le don'],
    ]);
  });
});
