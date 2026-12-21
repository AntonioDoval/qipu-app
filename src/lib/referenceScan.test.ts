import { describe, expect, it } from 'vitest';
import { createMemoryData } from '@/data/memory';
import type { Item } from '@/data';
import { planAutoScan, planScan, runScan } from './referenceScan';

const item = (id: string, title: string, surname: string, year: number, extra: Partial<Item> = {}): Item =>
  ({
    id, kind: 'bibliography', type: 'book', title, citekey: id, csl: { author: [{ family: surname }] }, metadata: {}, body: null,
    contentSource: 'drive_pdf', drive: null, pageCount: 3, hasTextLayer: true, anchorItemId: null, year, datePrecision: 'year',
    creatorsText: surname, sortCreator: surname, revision: 1, deletedAt: null, createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z',
    ...extra,
  }) as Item;

const a = item('a', 'Dynamics of the gift in the Andes', 'Rojas', 2020);
const b = item('b', 'Debt: The First 5,000 Years', 'Graeber', 2011);
const scan = item('s', 'A scanned book', 'Poe', 1990, { hasTextLayer: false });
const note = item('n', 'A note', 'x', 2020, { kind: 'note' });

describe('planScan', () => {
  it('reads every item with every other item the first time, skips notes, marks scans', () => {
    const jobs = planScan([a, b, scan, note], []);
    expect(jobs.map((j) => j.citing.id)).toEqual(['a', 'b', 's']);
    expect(jobs[0].targets.map((t) => t.id)).toEqual(['b', 's']);
    expect(jobs[2]).toMatchObject({ noText: true });
  });
  it('then reads only for items added since (a scan stays skipped), and nothing when nothing is new', () => {
    const checks = [a, b, scan].map((i) => ({ itemId: i.id, state: i.hasTextLayer ? ('done' as const) : ('no_text' as const), checkedAt: '2026-02-01T00:00:00Z' }));
    expect(planScan([a, b, scan], checks)).toEqual([]);
    const fresh = item('f', 'Kinship and the making of households', 'Smith', 2019, { createdAt: '2026-03-01T00:00:00Z' });
    const jobs = planScan([a, b, scan, fresh], checks);
    expect(jobs.map((j) => [j.citing.id, j.targets.map((t) => t.id), j.partial])).toEqual([
      ['a', ['f'], true],
      ['b', ['f'], true],
      ['f', ['a', 'b', 's'], false], // the new item itself is read for everything
    ]);
  });
  it('tries an item that had no text again once it has some, and "all" reads everything again', () => {
    const checks = [{ itemId: 's', state: 'no_text' as const, checkedAt: '2026-02-01T00:00:00Z' }];
    const now = { ...scan, hasTextLayer: true };
    expect(planScan([now], checks)).toEqual([]); // alone: nothing to look for
    expect(planScan([a, now], checks).map((j) => j.citing.id)).toContain('s');
    expect(planScan([a, b], [{ itemId: 'a', state: 'done', checkedAt: '2027-01-01T00:00:00Z' }, { itemId: 'b', state: 'done', checkedAt: '2027-01-01T00:00:00Z' }], { all: true })).toHaveLength(2);
  });
  it('for one item: its own text for everything, and the items already read for it alone', () => {
    const checks = [{ itemId: 'b', state: 'done' as const, checkedAt: '2026-02-01T00:00:00Z' }];
    const jobs = planScan([a, b], checks, { itemId: 'a' });
    expect(jobs.map((j) => [j.citing.id, j.targets.map((t) => t.id), j.partial])).toEqual([['a', ['b'], false], ['b', ['a'], true]]);
  });
});

describe('planAutoScan', () => {
  const read = { itemId: 'a', state: 'done' as const, checkedAt: '2026-02-01T00:00:00Z' };
  const added = (id: string) => item(id, `A new and longer title ${id}`, 'Smith', 2019, { createdAt: '2026-03-01T00:00:00Z' });

  it('after reading one item, does not go on to read the rest of the library', () => {
    expect(planAutoScan([a, b, scan], [read])).toEqual([]);
    expect(planAutoScan([a, b], [])).toEqual([]);
  });
  it('reads what is added later, but leaves a large import for the person', () => {
    expect(planAutoScan([a, b, added('f')], [read]).map((j) => j.citing.id)).toEqual(['a', 'f']);
    const many = Array.from({ length: 11 }, (_, i) => added(`m${i}`));
    expect(planAutoScan([a, b, ...many], [read])).toEqual([]);
  });
});

describe('runScan', () => {
  it('finds the citations, saves them, keeps decisions and earlier citations in a partial pass', async () => {
    const data = createMemoryData();
    const created = await Promise.all([a, b].map((i) => data.createItem({ kind: 'bibliography', type: 'book', title: i.title, csl: i.csl })));
    const [ra, rb] = created.map((c) => ({ ...c, hasTextLayer: true }));
    await data.savePageTexts(ra.id, ['Intro', '1. David Graeber, Debt: The First 5,000 Years (New York, 2011), 89.']);
    const steps: number[] = [];
    const first = await runScan(data, planScan([ra, rb], []), [], (p) => steps.push(p.done));
    expect(first).toMatchObject({ found: 1, done: 2, total: 2, failed: 0 });
    expect(steps).toEqual([0, 1, 2]);
    const refs = await data.listReferences();
    expect(refs).toHaveLength(1);
    expect(refs[0]).toMatchObject({ citingItemId: ra.id, citedItemId: rb.id, page: 2, confidence: 'sure', status: 'auto' });
    // b has no stored text: marked as read with no text.
    expect((await data.listReferenceChecks()).find((c) => c.itemId === rb.id)?.state).toBe('no_text');

    // A new item is added: a partial pass for it keeps the citation already found.
    const fresh = await data.createItem({ kind: 'bibliography', type: 'book', title: 'Something new entirely different', csl: { author: [{ family: 'Zed' }] } });
    const checks = await data.listReferenceChecks();
    const jobs = planScan([ra, rb, fresh], checks.map((c) => ({ ...c, checkedAt: '2000-01-01T00:00:00Z' })));
    await runScan(data, jobs, await data.listReferences());
    expect((await data.listReferences()).filter((r) => r.citingItemId === ra.id)).toHaveLength(1);
  });
  it('stops when asked and counts the ones that failed', async () => {
    const broken = { loadPageTexts: async () => { throw new Error('no'); }, saveReferences: async () => {} };
    const result = await runScan(broken, planScan([a, b], []), []);
    expect(result).toMatchObject({ done: 2, failed: 2 });
    const stop = new AbortController();
    stop.abort();
    expect((await runScan(broken, planScan([a, b], []), [], undefined, stop.signal)).done).toBe(0);
  });
});
