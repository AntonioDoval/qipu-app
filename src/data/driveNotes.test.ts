import { afterEach, describe, expect, it, vi } from 'vitest';
import { createNoteFile, listNoteFiles, updateNoteFile } from './drive';

const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });
const raw = (id: string, over: object = {}) => ({ id, name: `${id}.md`, parents: ['notes'], appProperties: { qipu: 'note', qipuId: `n-${id}`, qipuHash: 'h1' }, ...over });
type Call = [string, { method?: string; body?: Blob | string; headers: Record<string, string> }];

afterEach(() => vi.unstubAllGlobals());

describe('notes as files in Google Drive (Google simulated)', () => {
  it("finds Qipu's note copies anywhere in Drive, page by page", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(json({ nextPageToken: 'p2', files: [raw('a')] }))
      .mockResolvedValueOnce(json({ files: [raw('b'), { id: 'x', name: 'x.md' }] }));
    vi.stubGlobal('fetch', fetchMock);
    const files = await listNoteFiles('tok');
    expect(files.map((f) => [f.id, f.noteId, f.hash])).toEqual([
      ['a', 'n-a', 'h1'],
      ['b', 'n-b', 'h1'],
    ]); // a file without Qipu's marks is ignored
    const first = new URL((fetchMock.mock.calls[0] as Call)[0]);
    expect(first.searchParams.get('q')).toBe("appProperties has { key='qipu' and value='note' } and trashed = false");
    expect(new URL((fetchMock.mock.calls[1] as Call)[0]).searchParams.get('pageToken')).toBe('p2');
  });

  it('creates a copy with its marks and text in one request', async () => {
    const fetchMock = vi.fn(async () => json(raw('new')));
    vi.stubGlobal('fetch', fetchMock);
    await createNoteFile('tok', 'notes', { noteId: 'n-new', name: 'Ayni.md', content: '---\nqipu-id: n-new\n---\n\nTexto', hash: 'h9' });
    const [url, init] = fetchMock.mock.calls[0] as unknown as Call;
    expect(url).toContain('uploadType=multipart');
    expect(init.method).toBe('POST');
    const body = await (init.body as Blob).text();
    const meta = JSON.parse(body.split('\r\n\r\n')[1].split('\r\n')[0]);
    expect(meta).toEqual({ name: 'Ayni.md', mimeType: 'text/markdown', parents: ['notes'], appProperties: { qipu: 'note', qipuId: 'n-new', qipuHash: 'h9' } });
    expect(body).toContain('\r\n\r\n---\nqipu-id: n-new\n---\n\nTexto\r\n--');
    expect(init.headers['Content-Type']).toMatch(/^multipart\/related; boundary=qipu/);
  });

  it('renames and moves to the trash folder without resending unchanged text', async () => {
    const fetchMock = vi.fn(async () => json(raw('a', { parents: ['trash'] })));
    vi.stubGlobal('fetch', fetchMock);
    const out = await updateNoteFile('tok', 'a', { noteId: 'n-a', name: 'Nuevo.md', content: null, hash: 'h1' }, { from: ['notes'], to: 'trash' });
    const [url, init] = fetchMock.mock.calls[0] as unknown as Call;
    const u = new URL(url);
    expect(u.pathname).toBe('/drive/v3/files/a');
    expect(u.searchParams.get('addParents')).toBe('trash');
    expect(u.searchParams.get('removeParents')).toBe('notes');
    expect(JSON.parse(init.body as string)).toEqual({ name: 'Nuevo.md', appProperties: { qipu: 'note', qipuId: 'n-a', qipuHash: 'h1' } });
    expect(out.parents).toEqual(['trash']);
  });

  it('sends new text to the upload address when the note changed', async () => {
    const fetchMock = vi.fn(async () => json(raw('a')));
    vi.stubGlobal('fetch', fetchMock);
    await updateNoteFile('tok', 'a', { noteId: 'n-a', name: 'a.md', content: 'nuevo', hash: 'h2' });
    const [url, init] = fetchMock.mock.calls[0] as unknown as Call;
    expect(url).toMatch(/^https:\/\/www\.googleapis\.com\/upload\/drive\/v3\/files\/a\?/);
    expect(new URL(url).searchParams.get('uploadType')).toBe('multipart');
    expect(new URL(url).searchParams.has('addParents')).toBe(false);
    expect(init.method).toBe('PATCH');
    expect(await (init.body as Blob).text()).toContain('nuevo');
  });
});
