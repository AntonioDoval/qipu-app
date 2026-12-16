// The second step of the search in PDF pages (migration 013): passages for the matching pages,
// asked for in small batches, a few at a time, so no request comes near the database's time limit.

import type { QipuData } from './repository';
import type { PageHit, PagePassage } from './types';
import type { ParsedSearch } from '@/lib/searchWords';

/** Pages per request (the database takes at most 100). */
export const PASSAGE_BATCH = 60;
/** Requests at once. */
const PARALLEL = 3;

/**
 * The passages of `hits`, batch by batch. Each page comes back with its passages, or once with an
 * empty snippet when none could be made. `onBatch` gets each batch's pages as they arrive (for a
 * list that fills in); a failed batch is reported there too and gives empty snippets.
 */
export async function passagesInBatches(
  data: Pick<QipuData, 'pagePassages'>,
  search: ParsedSearch,
  hits: PageHit[],
  onBatch?: (passages: PagePassage[], error?: unknown) => void,
): Promise<PagePassage[]> {
  const batches: PageHit[][] = [];
  for (let i = 0; i < hits.length; i += PASSAGE_BATCH) batches.push(hits.slice(i, i + PASSAGE_BATCH));
  const results: PagePassage[][] = new Array(batches.length);
  let next = 0;
  const worker = async () => {
    while (next < batches.length) {
      const k = next++;
      const batch = batches[k];
      let found: Pick<PagePassage, 'itemId' | 'page' | 'snippet'>[] = [];
      let error: unknown;
      try {
        found = await data.pagePassages(search, batch);
      } catch (e) {
        error = e;
      }
      const byPage = new Map<string, string[]>();
      for (const f of found) {
        const key = `${f.itemId}\u0000${f.page}`;
        byPage.set(key, [...(byPage.get(key) ?? []), f.snippet]);
      }
      results[k] = batch.flatMap((h) => (byPage.get(`${h.itemId}\u0000${h.page}`) ?? ['']).map((snippet) => ({ ...h, snippet })));
      onBatch?.(results[k], error);
    }
  };
  await Promise.all(Array.from({ length: Math.min(PARALLEL, batches.length) }, worker));
  return results.flat();
}
