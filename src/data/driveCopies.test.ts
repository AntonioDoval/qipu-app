import { afterEach, describe, expect, it, vi } from 'vitest';
import { createGoogleDocFromWord, createMarkdownCopy, listFolderFiles, listMarkdownCopies, moveFile, updateMarkdownCopy } from './drive';

const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });
const raw = (id: string, over: object = {}) => ({ id, name: `${id}.md`, parents: ['notes'], appProperties: { qipu: 'note', qipuId: `n-${id}`, qipuHash: 'h1' }, ...over });
type Call = [string, { method?: string; body?: Blob | string; headers: Record<string, string> }];

afterEach(() => vi.unstubAllGlobals());

describe('notes and pasted texts as files in Google Drive (Google simulated)', () => {
  it("finds Qipu's copies anywhere in Drive, page by page, and tells notes from pasted texts", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(json({ nextPageToken: 'p2', files: [raw('a')] }))
      .mockResolvedValueOnce(json({ files: [raw('b', { appProperties: { qipu: 'text', qipuId: 'n-b', qipuHash: 'h1' } }), { id: 'x', name: 'x.md' }] }));
    vi.stubGlobal('fetch', fetchMock);
    const files = await listMarkdownCopies('tok');
    expect(files.map((f) => [f.id, f.kind, f.itemId, f.hash])).toEqual([
      ['a', 'note', 'n-a', 'h1'],
      ['b', 'text', 'n-b', 'h1'],
    ]); // a file without Qipu's marks is ignored
    const first = new URL((fetchMock.mock.calls[0] as Call)[0]);
    expect(first.searchParams.get('q')).toBe(
      "(appProperties has { key='qipu' and value='note' } or appProperties has { key='qipu' and value='text' } or appProperties has { key='qipu' and value='reference' } or appProperties has { key='qipu' and value='library' }) and trashed = false",
    );
    expect(new URL((fetchMock.mock.calls[1] as Call)[0]).searchParams.get('pageToken')).toBe('p2');
  });

  it('creates a copy with its marks and text in one request', async () => {
    const fetchMock = vi.fn(async () => json(raw('new')));
    vi.stubGlobal('fetch', fetchMock);
    await createMarkdownCopy('tok', 'notes', { kind: 'note', itemId: 'n-new', name: 'Ayni.md', content: '---\nqipu-id: n-new\n---\n\nTexto', hash: 'h9' });
    const [url, init] = fetchMock.mock.calls[0] as unknown as Call;
    expect(url).toContain('uploadType=multipart');
    expect(init.method).toBe('POST');
    const body = await (init.body as Blob).text();
    const meta = JSON.parse(body.split('\r\n\r\n')[1].split('\r\n')[0]);
    expect(meta).toEqual({ name: 'Ayni.md', mimeType: 'text/markdown', parents: ['notes'], appProperties: { qipu: 'note', qipuId: 'n-new', qipuHash: 'h9' } });
    expect(body).toContain('\r\n\r\n---\nqipu-id: n-new\n---\n\nTexto\r\n--');
    expect(init.headers['Content-Type']).toMatch(/^multipart\/related; boundary=qipu/);
  });

  it('asks Drive to turn an exported Word file into a Google Doc', async () => {
    const fetchMock = vi.fn(async () => json({ id: 'doc1', name: 'Ayni' }));
    vi.stubGlobal('fetch', fetchMock);
    const word = new Blob(['PK…'], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
    expect(await createGoogleDocFromWord('tok', 'exports', 'Ayni', word)).toEqual({ id: 'doc1', name: 'Ayni' });
    const [url, init] = fetchMock.mock.calls[0] as unknown as Call;
    expect(url).toContain('/upload/drive/v3/files?uploadType=multipart');
    const body = await (init.body as Blob).text();
    expect(JSON.parse(body.split('\r\n\r\n')[1].split('\r\n')[0])).toEqual({ name: 'Ayni', mimeType: 'application/vnd.google-apps.document', parents: ['exports'] });
    expect(body).toContain('Content-Type: application/vnd.openxmlformats-officedocument.wordprocessingml.document\r\n\r\nPK…');
  });

  it('writes library.json as JSON', async () => {
    const fetchMock = vi.fn(async () => json(raw('lib', { appProperties: { qipu: 'library', qipuId: 'library', qipuHash: 'h1' } })));
    vi.stubGlobal('fetch', fetchMock);
    const out = await createMarkdownCopy('tok', 'root', { kind: 'library', itemId: 'library', name: 'library.json', content: '[]\n', hash: 'h1' });
    const body = await ((fetchMock.mock.calls[0] as unknown as Call)[1].body as Blob).text();
    expect(JSON.parse(body.split('\r\n\r\n')[1].split('\r\n')[0]).mimeType).toBe('application/json');
    expect(body).toContain('Content-Type: application/json; charset=UTF-8\r\n\r\n[]\n\r\n--');
    expect(out.kind).toBe('library');
  });

  it('renames and moves to the trash folder without resending unchanged text', async () => {
    const fetchMock = vi.fn(async () => json(raw('a', { parents: ['trash'] })));
    vi.stubGlobal('fetch', fetchMock);
    const out = await updateMarkdownCopy('tok', 'a', { kind: 'note', itemId: 'n-a', name: 'Nuevo.md', content: null, hash: 'h1' }, { from: ['notes'], to: 'trash' });
    const [url, init] = fetchMock.mock.calls[0] as unknown as Call;
    const u = new URL(url);
    expect(u.pathname).toBe('/drive/v3/files/a');
    expect(u.searchParams.get('addParents')).toBe('trash');
    expect(u.searchParams.get('removeParents')).toBe('notes');
    expect(JSON.parse(init.body as string)).toEqual({ name: 'Nuevo.md', appProperties: { qipu: 'note', qipuId: 'n-a', qipuHash: 'h1' } });
    expect(out.parents).toEqual(['trash']);
  });

  it('sends new text to the upload address when the item changed', async () => {
    const fetchMock = vi.fn(async () => json(raw('a')));
    vi.stubGlobal('fetch', fetchMock);
    await updateMarkdownCopy('tok', 'a', { kind: 'text', itemId: 'n-a', name: 'a.md', content: 'nuevo', hash: 'h2' });
    const [url, init] = fetchMock.mock.calls[0] as unknown as Call;
    expect(url).toMatch(/^https:\/\/www\.googleapis\.com\/upload\/drive\/v3\/files\/a\?/);
    expect(new URL(url).searchParams.get('uploadType')).toBe('multipart');
    expect(new URL(url).searchParams.has('addParents')).toBe(false);
    expect(init.method).toBe('PATCH');
    const body = await (init.body as Blob).text();
    expect(body).toContain('nuevo');
    expect(body).toContain('"qipu":"text"');
  });

  it("lists the trash folder's files with where they came from", async () => {
    const fetchMock = vi.fn(async () => json({ files: [{ id: 'p1', appProperties: { qipuFrom: 'qipu,other' } }, { id: 'p2' }] }));
    vi.stubGlobal('fetch', fetchMock);
    expect(await listFolderFiles('tok', 'trash')).toEqual([
      { id: 'p1', from: ['qipu', 'other'] },
      { id: 'p2', from: [] },
    ]);
    const q = new URL((fetchMock.mock.calls[0] as unknown as Call)[0]).searchParams.get('q');
    expect(q).toBe("'trash' in parents and mimeType != 'application/vnd.google-apps.folder' and trashed = false");
  });

  it('moves a PDF into the trash folder remembering its folder, and back', async () => {
    const fetchMock = vi.fn(async () => json({ id: 'p1' }));
    vi.stubGlobal('fetch', fetchMock);
    await moveFile('tok', 'p1', { add: ['trash'], remove: ['qipu'], from: ['qipu'] });
    await moveFile('tok', 'p1', { add: ['qipu'], remove: ['trash'], from: null });
    const [toTrash, back] = fetchMock.mock.calls as unknown as Call[];
    const u = new URL(toTrash[0]);
    expect([u.pathname, u.searchParams.get('addParents'), u.searchParams.get('removeParents')]).toEqual(['/drive/v3/files/p1', 'trash', 'qipu']);
    expect(toTrash[1].method).toBe('PATCH');
    expect(JSON.parse(toTrash[1].body as string)).toEqual({ appProperties: { qipuFrom: 'qipu' } });
    expect(new URL(back[0]).searchParams.get('addParents')).toBe('qipu');
    expect(JSON.parse(back[1].body as string)).toEqual({ appProperties: { qipuFrom: null } });
  });
});
