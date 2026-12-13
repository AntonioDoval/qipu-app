// The PDF text passages a matrix's columns find (spec §7C, "annotations + text"): fetched from the
// database by the matrix view, and kept here for this session so the .md copy in Drive can include
// them without asking the database again. Keyed by what was asked (the words and the PDFs).

import type { Item, PagePassage } from '@/data';
import { textColumns, type MatrixSettings } from '@/lib/matrix';

const cache = new Map<string, PagePassage[]>();
const MAX = 100;

export interface PageQuery {
  /** The column's key. */
  column: string;
  /** Its words (searchWords.ts syntax). */
  text: string;
  /** The PDFs among the rows. */
  itemIds: string[];
  cacheKey: string;
}

/** What to ask the database for: each text column, in the rows that are PDFs. */
export function pageQueries(settings: MatrixSettings, rows: Item[]): PageQuery[] {
  const itemIds = rows.filter((r) => r.contentSource === 'drive_pdf').map((r) => r.id).sort();
  if (!itemIds.length) return [];
  return textColumns(settings).map((c) => ({ column: c.key, text: c.text, itemIds, cacheKey: `${c.tsq}\u0000${itemIds.join(',')}` }));
}

export const cachedPages = (cacheKey: string) => cache.get(cacheKey);

export function rememberPages(cacheKey: string, passages: PagePassage[]) {
  cache.delete(cacheKey);
  cache.set(cacheKey, passages);
  if (cache.size > MAX) cache.delete(cache.keys().next().value!);
}

/** Every text column's passages from what is kept; null when one of them has not been fetched. */
export function pagesFromCache(settings: MatrixSettings, rows: Item[]): Map<string, PagePassage[]> | null {
  const out = new Map<string, PagePassage[]>();
  for (const q of pageQueries(settings, rows)) {
    const found = cache.get(q.cacheKey);
    if (!found) return null;
    out.set(q.column, found);
  }
  return out;
}
