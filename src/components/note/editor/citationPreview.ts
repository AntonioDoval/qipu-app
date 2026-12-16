// How the note editor shows citations: each [@key, p. 81] in the chosen style. All the works the
// note cites are given to the style together, so two by the same author and year read "1925a" and
// "1925b". Results are kept until the set of cited works changes.

import type { Item } from '@/data';
import type { Citation, CitationCluster } from '@/lib/citations';
import { citedKeys, parseCitations } from '@/lib/pandocCite';

type Shown = { html: string; text: string } | null;

export function citationPreview(
  items: Item[],
  clusters: (items: Item[], list: CitationCluster[]) => (Citation | null)[],
): (raw: string, doc: () => string) => Shown {
  const byKey = new Map(items.filter((i) => !i.deletedAt && i.citekey).map((i) => [i.citekey!, i]));
  const shown = new Map<string, Shown>();
  let cited = '';
  let citedItems: Item[] = [];
  let lastDoc: string | null = null;

  return (raw, doc) => {
    const text = doc();
    if (text !== lastDoc) {
      lastDoc = text;
      const keys = citedKeys(text).filter((k) => byKey.has(k)).sort();
      if (keys.join(',') !== cited) {
        cited = keys.join(',');
        citedItems = keys.map((k) => byKey.get(k)!);
        shown.clear();
      }
    }
    if (shown.has(raw)) return shown.get(raw)!;
    const [c] = parseCitations(raw);
    const parts = c?.items.map((part) => ({ item: byKey.get(part.key), part })) ?? [];
    const result =
      !c || !parts.length || parts.some((p) => !p.item)
        ? null
        : clusters(citedItems, [
            {
              mode: c.mode,
              parts: parts.map(({ item, part }) => ({
                id: item!.id,
                locator: part.suffix || null,
                prefix: part.prefix,
                suppressAuthor: part.suppressAuthor,
              })),
            },
          ])[0];
    shown.set(raw, result);
    return result;
  };
}
