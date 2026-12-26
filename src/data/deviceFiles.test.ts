import { afterEach, describe, expect, it, vi } from 'vitest';
import { createDriveFolder } from './browser/driveFolder';
import { writeDeviceFile } from './drive';

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...headers } });
const raw = (id: string, part = 'changes', over: object = {}) => ({ id, appProperties: { qipu: 'sync', qipuDevice: 'dev-1', qipuPart: part, qipuSince: '5', qipuTo: '9' }, ...over });
type Call = [string, { method?: string; body?: Blob | string; headers: Record<string, string> }];
const file = { device: 'dev-1', part: 'changes', since: 5, to: 9 } as const;
const folder = () => createDriveFolder({ token: async () => 'tok', qipuFolder: async () => 'root' });

afterEach(() => vi.unstubAllGlobals());

describe("the devices' files in Google Drive (Google simulated)", () => {
  it('lists them by their label, with what each one holds', async () => {
    const fetchMock = vi.fn().mockResolvedValue(json({ files: [raw('a'), raw('b', 'library'), { id: 'x' }] }));
    vi.stubGlobal('fetch', fetchMock);
    expect(await folder().list()).toEqual([{ id: 'a', ...file }, { id: 'b', ...file, part: 'library' }]);
    expect(new URL((fetchMock.mock.calls[0] as Call)[0]).searchParams.get('q')).toBe("appProperties has { key='qipu' and value='sync' } and trashed = false");
  });

  it('a new one goes in the Sync folder, made if missing; its label and content in one request', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(json({ files: [] }))
      .mockResolvedValueOnce(json({ id: 'sync', name: 'Sync' }))
      .mockImplementation(async () => json(raw('new')));
    vi.stubGlobal('fetch', fetchMock);
    const f = folder();
    expect(await f.write(null, { ...file, name: 'Mac', last: 77 }, '{"rows":[]}')).toEqual({ id: 'new', ...file });
    const [url, init] = fetchMock.mock.calls[2] as Call;
    expect(url).toContain('/files?uploadType=multipart');
    expect(init.method).toBe('POST');
    const body = await (init.body as Blob).text();
    expect(JSON.parse(body.split('\r\n\r\n')[1].split('\r\n')[0])).toEqual({
      name: 'Mac dev- – changes.json',
      mimeType: 'application/json',
      parents: ['sync'],
      appProperties: { qipu: 'sync', qipuDevice: 'dev-1', qipuPart: 'changes', qipuSince: '5', qipuTo: '9', qipuName: 'Mac', qipuLast: '77' },
    });
    expect(body).toContain('{"rows":[]}');
    // The next one: no need to look for the folder again.
    await f.write(null, file, '{}');
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });

  it('says when each device last synced: by its label, or by the file for those from before', async () => {
    const labelled = raw('a', 'changes', { modifiedTime: '2026-12-26T10:00:00Z' });
    vi.stubGlobal('fetch', vi.fn(async () => json({ files: [labelled, { ...labelled, id: 'b', appProperties: { ...labelled.appProperties, qipuName: 'iPhone', qipuLast: '77' } }] })));
    expect((await folder().list()).map((f) => [f.name, f.last])).toEqual([[undefined, Date.parse('2026-12-26T10:00:00Z')], ['iPhone', 77]]);
  });

  it('a new name goes on the file without writing its content; removing one sends it to the trash', async () => {
    const fetchMock = vi.fn(async () => json({ id: 'a' }));
    vi.stubGlobal('fetch', fetchMock);
    await folder().label({ id: 'a', ...file, name: 'My phone', last: 77 });
    await folder().remove('a');
    const calls = fetchMock.mock.calls as unknown as Call[];
    expect(calls.map(([url, init]) => [url.includes('/upload/'), init.method])).toEqual([[false, 'PATCH'], [false, 'PATCH']]);
    expect(JSON.parse(calls[0][1].body as string)).toEqual({ name: 'My phone dev- – changes.json', appProperties: { qipuName: 'My phone', qipuLast: '77' } });
    expect(JSON.parse(calls[1][1].body as string)).toEqual({ trashed: true });
  });

  it('looks for the Sync folder again when it was removed', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(json({ files: [{ id: 'old', name: 'Sync' }] }))
      .mockResolvedValueOnce(json({ error: { message: 'File not found' } }, 404))
      .mockResolvedValueOnce(json({ files: [] }))
      .mockResolvedValueOnce(json({ id: 'sync', name: 'Sync' }))
      .mockResolvedValueOnce(json(raw('new')));
    vi.stubGlobal('fetch', fetchMock);
    expect((await folder().write(null, file, '{}'))?.id).toBe('new');
  });

  it('writing over one that is gone, or in the trash, says so', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json({}, 404)));
    expect(await writeDeviceFile('tok', { id: 'a' }, file, 'n', '{}')).toBeNull();
    vi.stubGlobal('fetch', vi.fn(async () => json(raw('a', 'changes', { trashed: true }))));
    expect(await writeDeviceFile('tok', { id: 'a' }, file, 'n', '{}')).toBeNull();
    vi.stubGlobal('fetch', vi.fn(async () => json({ error: { message: 'no' } }, 500)));
    await expect(writeDeviceFile('tok', { id: 'a' }, file, 'n', '{}')).rejects.toThrow('500');
  });

  it('a large one goes in two steps, over the same file', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(json({}, 200, { Location: 'https://upload.example/session' })).mockResolvedValueOnce(json(raw('a', 'library')));
    vi.stubGlobal('fetch', fetchMock);
    const content = 'x'.repeat(4_100_000);
    expect(await writeDeviceFile('tok', { id: 'a' }, { ...file, part: 'library' }, 'n', content)).toEqual({ id: 'a', ...file, part: 'library' });
    const [[url, init], [session, put]] = fetchMock.mock.calls as Call[];
    expect(url).toContain('/files/a?uploadType=resumable');
    expect(init.method).toBe('PATCH');
    expect(JSON.parse(init.body as string).appProperties.qipuTo).toBe('9');
    expect(session).toBe('https://upload.example/session');
    expect((put.body as Blob).size).toBe(content.length);
  });
});
