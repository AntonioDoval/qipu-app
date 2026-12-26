// The address of an open item, written and read here and nowhere else.
//
// "/item?id=…" (2026-12-26; before, "/item/…"): one page for every item, so it can be made in
// advance and kept once for everybody. The old addresses are redirected (next.config.mjs).

/** Where to go inside the item: an annotation, a word to search, a page. */
export interface ItemPlace {
  annotation?: string;
  word?: string;
  page?: number | string;
}

/** An item's address: itemHref(id), itemHref(id, { page: 81 }). */
export function itemHref(id: string, at: ItemPlace = {}): string {
  const params = new URLSearchParams({ id });
  if (at.annotation) params.set('a', at.annotation);
  if (at.word) params.set('q', at.word);
  if (at.page != null) params.set('p', String(at.page));
  return `/item?${params}`;
}

/** The item an address opens; null for the library and any other page. */
export function itemIdOf(href: string): string | null {
  const query = /^\/item\/?\?([^#]*)/.exec(href)?.[1];
  return (query && new URLSearchParams(query).get('id')) || null;
}

/**
 * Which screen an address shows, to tell one from another: the item's address without the place
 * inside it (a highlight, a page), or the path of any other page.
 */
export function screenOf(href: string): string {
  const id = itemIdOf(href);
  return id ? itemHref(id) : href.split(/[?#]/)[0];
}
