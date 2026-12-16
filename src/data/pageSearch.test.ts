import { describe, expect, it } from 'vitest';
import { parseSearch } from '@/lib/searchWords';
import { PASSAGE_BATCH, passagesInBatches } from './pageSearch';

describe('passagesInBatches', () => {
  const hits = Array.from({ length: PASSAGE_BATCH * 2 + 5 }, (_, k) => ({ itemId: `i${k % 3}`, page: k + 1, pageCount: 9 }));

  it('asks in batches and keeps every page, with an empty snippet when none came back', async () => {
    const asked: number[] = [];
    const data = {
      pagePassages: async (_s: unknown, pages: { itemId: string; page: number }[]) => {
        asked.push(pages.length);
        return pages.filter((p) => p.page % 2).flatMap((p) => [{ ...p, snippet: `⟦a⟧ ${p.page}` }, { ...p, snippet: `⟦b⟧ ${p.page}` }]);
      },
    };
    const out = await passagesInBatches(data, parseSearch('a'), hits);
    expect(asked.sort((a, b) => a - b)).toEqual([5, PASSAGE_BATCH, PASSAGE_BATCH]);
    expect(out.filter((p) => p.page === 1).map((p) => p.snippet)).toEqual(['⟦a⟧ 1', '⟦b⟧ 1']);
    expect(out.find((p) => p.page === 2)).toEqual({ itemId: 'i1', page: 2, pageCount: 9, snippet: '' });
    expect(new Set(out.map((p) => p.page)).size).toBe(hits.length);
  });

  it('reports a failed batch and goes on with the others', async () => {
    const errors: unknown[] = [];
    let calls = 0;
    const data = {
      pagePassages: async (_s: unknown, pages: { itemId: string; page: number }[]) => {
        if (calls++ === 0) throw new Error('timeout');
        return pages.map((p) => ({ ...p, snippet: '⟦x⟧' }));
      },
    };
    const out = await passagesInBatches(data, parseSearch('x'), hits, (_batch, error) => error && errors.push(error));
    expect(errors).toHaveLength(1);
    expect(out.filter((p) => p.snippet === '')).toHaveLength(PASSAGE_BATCH);
    expect(out).toHaveLength(hits.length);
  });
});
