// Document keywords: the second, quieter layer next to the user's tags.
// They come from the document (export, journal, PDF) — csl.keyword — and later also from Qipu
// itself (metadata.keywords_auto). They are searched and filtered, never shown as tags.

import type { Item } from '@/data/types';
import { foldText } from './format';

export function splitKeywords(text: unknown): string[] {
  if (typeof text !== 'string') return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const k of text.split(/[;,]/).map((s) => s.trim()).filter(Boolean)) {
    const key = foldText(k);
    if (!seen.has(key)) {
      seen.add(key);
      out.push(k);
    }
  }
  return out;
}

/** The document's keywords, then the automatic ones. */
export function itemKeywords(item: Pick<Item, 'csl' | 'metadata'>): string[] {
  return splitKeywords([item.csl.keyword, item.metadata.keywords_auto].filter((x) => typeof x === 'string').join(', '));
}

export function hasKeyword(item: Pick<Item, 'csl' | 'metadata'>, keyword: string): boolean {
  const k = foldText(keyword);
  return itemKeywords(item).some((x) => foldText(x) === k);
}
