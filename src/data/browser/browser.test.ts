// What the library in the browser does beyond the shared tests (../supabase.integration.test.ts):
// several tabs on one database, requests sent twice, and the rules SQLite has to be told.
import { afterEach, describe, expect, it } from 'vitest';
import { parseSearch } from '@/lib/searchWords';
import { toFtsQuery } from './ftsQuery';
import { createHost, type HostOptions } from './host';
import type { EngineResult, Row, TableRequest } from './protocol';
import { createTestBrowserData, createTestEngine } from './testing';
import type { Engine } from './engine';

const table = (r: Partial<TableRequest> & Pick<TableRequest, 'table' | 'op'>): TableRequest => ({ type: 'table', filters: [], columns: null, ...r });
const newTag = (path: string) => table({ table: 'tags', op: 'insert', rows: [{ path }], columns: 'id, path' });
const allTags = table({ table: 'tags', op: 'select', columns: 'path', order: [{ column: 'path', ascending: true }] });
const paths = (r: EngineResult) => (r.data as Row[]).map((t) => t.path);

/** A lock and a channel like the browser's, shared by the "tabs" of a test. */
function browserWith(engine: Engine) {
  let queue = Promise.resolve<unknown>(undefined);
  type Channel = HostOptions['channel'];
  const channels = new Set<Channel>();
  const hosts: ReturnType<typeof createHost>[] = [];
  let opened = 0;
  return {
    opened: () => opened,
    tab(patch: Partial<HostOptions> = {}) {
      const channel: Channel = {
        onmessage: null,
        postMessage: (m) => channels.forEach((c) => c !== channel && queueMicrotask(() => c.onmessage?.({ data: structuredClone(m) }))),
      };
      channels.add(channel);
      const host = createHost({
        lockName: 'x',
        channel,
        locks: { request: (_name, held) => (queue = queue.then(held, held)) },
        open: async () => {
          opened++;
          return engine;
        },
        resendMs: 10,
        ...patch,
      });
      hosts.push(host);
      return host;
    },
    closeAll: () => hosts.forEach((h) => h.close()),
  };
}

describe('one database, several tabs', () => {
  let browser: ReturnType<typeof browserWith>;
  afterEach(() => browser.closeAll());

  it('one tab opens the database and answers for the others', async () => {
    browser = browserWith(await createTestEngine());
    const [one, two] = [browser.tab(), browser.tab()];
    await one.ask(newTag('ayni'));
    await two.ask(newTag('minga'));
    expect(paths(await one.ask(allTags))).toEqual(['ayni', 'minga']);
    expect(paths(await two.ask(allTags))).toEqual(['ayni', 'minga']);
    expect(browser.opened()).toBe(1);
  });

  it('when that tab closes, another takes over and nothing waiting is lost', async () => {
    browser = browserWith(await createTestEngine());
    const [one, two] = [browser.tab(), browser.tab()];
    await one.ask(allTags);
    await two.ask(newTag('before'));
    one.close();
    const saved = await two.ask(newTag('after'));
    expect(saved.error).toBeNull();
    expect(paths(await two.ask(allTags))).toEqual(['after', 'before']);
    expect(browser.opened()).toBe(2);
  });

  it('a change whose answer was lost is sent again but done once', async () => {
    const engine = await createTestEngine();
    browser = browserWith(engine);
    let lost = 0;
    // The first tab saves the change and closes before answering.
    const dying: Engine = { run: (r, id) => (r.type === 'table' && r.op === 'insert' && !lost++ ? (engine.run(r, id), one.close(), { data: null, error: null, count: null }) : engine.run(r, id)) };
    const channelOnly = browser.tab({ open: async () => dying });
    const one = { close: () => channelOnly.close() };
    await channelOnly.ask(allTags);
    const two = browser.tab();
    // Its answer is thrown away: the message is dropped on the way.
    const result = await two.ask(newTag('once'));
    expect(result.error).toBeNull();
    expect(paths(await two.ask(allTags))).toEqual(['once']);
  });

  it('says so when the database cannot be opened, or nobody answers', async () => {
    browser = browserWith(await createTestEngine());
    const failing = browser.tab({ open: () => Promise.reject(new Error('no room')) });
    expect((await failing.ask(allTags)).error?.message).toContain('no room');
    browser.tab({ open: () => new Promise(() => undefined) }).ask(allTags).catch(() => undefined);
    const waiting = browser.tab({ giveUpMs: 30 });
    expect((await waiting.ask(allTags)).error?.message).toContain('another tab');
  });
});

describe('the engine', () => {
  it('answers a request with the same number once', async () => {
    const engine = await createTestEngine();
    const first = engine.run(newTag('uno'), 'request-1');
    expect(engine.run(newTag('uno'), 'request-1')).toEqual(first);
    // Another number is another request: the tag is already there.
    expect(engine.run(newTag('UNO'), 'request-2').error?.code).toBe('23505');
  });

  it('saves all the rows of a request or none', async () => {
    const engine = await createTestEngine();
    const result = engine.run(table({ table: 'tags', op: 'insert', rows: [{ path: 'a' }, { path: 'b' }, { path: 'A' }] }));
    expect(result.error?.code).toBe('23505');
    expect(paths(engine.run(allTags))).toEqual([]);
  });

  it('counts and changes rows with or without a condition', async () => {
    const engine = await createTestEngine();
    engine.run(table({ table: 'tags', op: 'insert', rows: [{ path: 'a' }, { path: 'b' }] }));
    const count = (filters: TableRequest['filters']) => engine.run(table({ table: 'tags', op: 'select', columns: 'id', countOnly: true, filters })).count;
    expect([count([]), count([{ column: 'path', op: 'eq', value: 'a' }])]).toEqual([2, 1]);
    expect(engine.run(table({ table: 'tags', op: 'update', rows: [{ color: '#112233' }] })).error).toBeNull();
    expect(count([{ column: 'color', op: 'not-null' }])).toBe(2);
    expect(engine.run(table({ table: 'tags', op: 'delete' })).error).toBeNull();
    expect(count([])).toBe(0);
  });

  it('refuses names that are not tables or columns', async () => {
    const engine = await createTestEngine();
    expect(engine.run(table({ table: 'tags; drop table tags', op: 'select', columns: '*' })).error?.code).toBe('42703');
    expect(engine.run(allTags).error).toBeNull();
  });
});

describe('the library', () => {
  it('trash count, clearing everything and deciding on a citation', async () => {
    const data = await createTestBrowserData();
    const [a, b] = [await data.createItem({ kind: 'source', type: 'document', title: 'A' }), await data.createItem({ kind: 'source', type: 'document', title: 'B' })];
    await data.saveReferences(a.id, [{ citedItemId: b.id, page: 2, confidence: 'probable', via: 'title', doi: null, isbn: null, snippet: 'B, 1999' }], 'done');
    const [found] = await data.listReferences();
    await data.setReferenceStatus(found.id, 'confirmed');
    await data.saveReferences(a.id, [], 'done');
    expect((await data.listReferences()).map((r) => r.status)).toEqual(['confirmed']); // the person's decision stays
    await data.createProject({ name: 'P' });
    await data.setItemTags(a.id, ['t']);
    expect(await data.clearLibrary()).toEqual({ items: 2, projects: 1, tags: 1 });
    expect(await data.countTrash()).toBe(2);
    expect([await data.listItems(), await data.listItemTags(), await data.listProjects()]).toEqual([[], [], []]);
  });

  it('projects cannot be inside themselves', async () => {
    const data = await createTestBrowserData();
    const thesis = await data.createProject({ name: 'Thesis' });
    const chapter = await data.createProject({ name: 'Chapter', parentId: thesis.id });
    await expect(data.updateProject(thesis.id, { parentId: chapter.id })).rejects.toThrow(/inside itself/);
    expect((await data.updateProject(chapter.id, { parentId: null })).parentId).toBeNull();
  });

  it('text read again replaces the old text in the search, and leaves with its item', async () => {
    const engine = await createTestEngine();
    const item = (engine.run(table({ table: 'items', op: 'insert', rows: [{ kind: 'source', type: 'document', title: 'Acta' }], columns: 'id' })).data as Row[])[0].id as string;
    const save = (text: string) =>
      engine.run(table({ table: 'item_pages', op: 'upsert', onConflict: 'item_id,page', rows: [{ item_id: item, page: 1, text }] }));
    const found = (word: string) => (engine.run({ type: 'findPages', query: toFtsQuery(parseSearch(word))!, itemIds: null }).data as Row[]).length;
    save('La Asamblea del año');
    expect([found('asamblea'), found('ANO'), found('asam*'), found('feria')]).toEqual([1, 1, 1, 0]);
    save('La feria');
    expect([found('asamblea'), found('feria')]).toEqual([0, 1]);
    engine.run(table({ table: 'items', op: 'delete', filters: [{ column: 'id', op: 'eq', value: item }] }));
    expect(found('feria')).toBe(0);
  });

  it('orders names without minding capitals or accents', async () => {
    const data = await createTestBrowserData();
    for (const name of ['zapallo', 'Ébano', 'arroz']) await data.createProject({ name });
    expect((await data.listProjects()).map((p) => p.name)).toEqual(['arroz', 'Ébano', 'zapallo']);
  });
});

describe('toFtsQuery', () => {
  it('writes alternatives, phrases, beginnings of words and exclusions', () => {
    expect(toFtsQuery(parseSearch('deuda fiar; deber'))).toBe('("deuda" AND "fiar") OR ("deber")');
    expect(toFtsQuery(parseSearch('"todos deben" deud* -banco -"la feria"'))).toBe('(("todos deben" AND "deud" *) NOT ("banco" OR "la feria"))');
    expect(toFtsQuery(parseSearch(''))).toBeNull();
  });
});
