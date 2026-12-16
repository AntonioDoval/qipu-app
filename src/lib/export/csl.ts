// Qipu items as CSL-JSON, the open format that Zotero, Paperpile, Pandoc and citation styles read.

import type { Item } from '@/data/types';

/** CSL types for the built-in source types; a source of the user's own type is a "document". */
const SOURCE_TYPES: Record<string, string> = {
  interview: 'interview',
  document: 'document',
  archival: 'manuscript',
  webpage: 'webpage',
  image: 'graphic',
};

/** One reference (bibliography or source) in CSL-JSON, with the given id. */
export function cslItem(item: Pick<Item, 'kind' | 'type' | 'title' | 'csl'>, id: string): Record<string, unknown> {
  const type = item.kind === 'bibliography' ? item.type : (SOURCE_TYPES[item.type] ?? 'document');
  return { ...item.csl, id, type, title: item.title };
}
