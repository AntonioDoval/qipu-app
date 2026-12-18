// Qipu items as CSL-JSON, the open format that Zotero, Paperpile, Pandoc and citation styles read.

import type { Item } from '@/data/types';

/** CSL types for the built-in source types; a source of the user's own type is a "document". */
const SOURCE_TYPES: Record<string, string> = {
  interview: 'interview',
  document: 'document',
  archival: 'manuscript',
  webpage: 'webpage',
  post: 'post',
  image: 'graphic',
};

/** A social media handle as written in references: "@BillGates" (an "@" is added when missing). */
export function handleText(handle: unknown): string {
  const h = typeof handle === 'string' ? handle.trim().replace(/^@+/, '') : '';
  return h ? `@${h}` : '';
}

/**
 * One reference (bibliography or source) in CSL-JSON, with the given id. A post's handle goes
 * after its author's name in the reference list, as APA asks ("Gates, B. [@BillGates]"), as the
 * name's suffix (so citations in the text keep the name alone); a post with a handle and no
 * author has the handle as its author.
 */
export function cslItem(item: Pick<Item, 'kind' | 'type' | 'title' | 'csl'> & { metadata?: Item['metadata'] }, id: string): Record<string, unknown> {
  const type = item.kind === 'bibliography' ? item.type : (SOURCE_TYPES[item.type] ?? 'document');
  const out: Record<string, unknown> = { ...item.csl, id, type, title: item.title };
  const handle = item.kind === 'source' && item.type === 'post' ? handleText(item.metadata?.handle) : '';
  if (handle) {
    const [first, ...rest] = item.csl.author ?? [];
    out.author = first ? [{ ...first, suffix: `[${handle}]` }, ...rest] : [{ literal: handle }];
  }
  return out;
}
