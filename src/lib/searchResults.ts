// What a library search finds inside each item (spec §7): its passages, annotations first, then
// plain text (PDF pages from the database, notes and pasted texts here). Pure, so it is tested on
// its own (searchResults.test.ts); matrices use the same rules for their cells.
//
//   • With words (Enter): annotations whose text has them, then text passages. An item also shows
//     when only its title, authors, citekey, keywords or comment match (no passages then).
//   • With passage filters (tags, colors, types, "only in annotations"): annotations only, and only
//     those that pass. Without words, every annotation that passes (what Annotations mode was).
//   • A text passage already inside a shown annotation on the same page is left out.

import { itemComment, type Annotation, type Item, type PagePassage } from '@/data/types';
import { itemKeywords } from './keywords';
import { annotationFiltersOn, annotationPasses, quickMatch, type LibraryQuery } from './libraryQuery';
import { foldText } from './format';
import { firstMatch, markMatches, matchesSearch, passagesOf, type ParsedSearch } from './searchWords';

export interface SearchPassage {
  key: string;
  itemId: string;
  /** PDF page; null for notes and pasted texts (and annotations without a page). */
  page: number | null;
  /** The passage with matched words in ⟦ ⟧. */
  snippet: string;
  /** The annotation, for annotation passages; null for plain text. */
  annotation: Annotation | null;
}

export interface ItemResult {
  passages: SearchPassage[];
  /** How many of them are annotations (they come first). */
  annotationCount: number;
  /** PDF pages that also match but whose passages are not asked for (only the first few pages per PDF are). */
  otherPages: number;
  /** PDF pages whose passages are still on their way (the search asks for them in batches). */
  pendingPages: number;
}

/** Annotations are shown whole up to about this many characters. */
const ANNOTATION_LENGTH = 360;

/** Words of a text, folded, separated and padded by spaces (to look for a run of words in it). */
const wordRun = (text: string) => ` ${(foldText(text).match(/[\p{L}\p{N}]+/gu) ?? []).join(' ')} `;

/** The first matched word of a snippet with its neighbours ("las deudas del"), folded. */
function matchContext(snippet: string): string | null {
  const m = /⟦([^⟧]*)⟧/.exec(snippet);
  if (!m) return null;
  const before = wordRun(snippet.slice(0, m.index).replace(/[⟦⟧]/g, '')).trim().split(' ').filter(Boolean).slice(-1);
  const after = wordRun(snippet.slice(m.index + m[0].length).replace(/[⟦⟧]/g, '')).trim().split(' ').filter(Boolean).slice(0, 1);
  return [...before, wordRun(m[1]).trim(), ...after].join(' ');
}

/** Do the words match the item's own details (title, authors, citekey, keywords, comment)? */
export function detailsMatch(item: Item, text: string, search: ParsedSearch): boolean {
  const details = `${item.title} ${item.creatorsText} ${item.citekey ?? ''} ${itemKeywords(item).join(' ')} ${itemComment(item)}`;
  return matchesSearch(details, search) || quickMatch(item, text);
}

/**
 * For each source (items that passed the source filters), what to show under it. Sources missing
 * from the map are not shown. Null when there is nothing to look for (no words, no passage filters):
 * then the list is just the sources.
 */
export function searchResults(args: {
  sources: Item[];
  annotations: Annotation[];
  tagPathsByAnnotation: Map<string, string[]>;
  q: LibraryQuery;
  /** The parsed words of `q.fullText` (empty when none). */
  search: ParsedSearch;
  /** PDF page passages for the words (null while not searched). */
  pagePassages: PagePassage[] | null;
  /** Place of an annotation on its page (higher first), to keep reading order. */
  topOf?: (a: Annotation) => number;
}): Map<string, ItemResult> | null {
  const { sources, q, search } = args;
  const words = search.length > 0;
  const filtersOn = annotationFiltersOn(q);
  if (!words && !filtersOn) return null;
  const textToo = words && !filtersOn;
  const topOf = args.topOf ?? (() => 0);

  const annotationsByItem = new Map<string, Annotation[]>();
  for (const a of args.annotations) {
    if (a.deletedAt) continue;
    const list = annotationsByItem.get(a.itemId);
    if (list) list.push(a);
    else annotationsByItem.set(a.itemId, [a]);
  }
  const pagesByItem = new Map<string, PagePassage[]>();
  for (const p of args.pagePassages ?? []) {
    const list = pagesByItem.get(p.itemId);
    if (list) list.push(p);
    else pagesByItem.set(p.itemId, [p]);
  }

  const out = new Map<string, ItemResult>();
  for (const item of sources) {
    const notes: SearchPassage[] = [];
    const list = (annotationsByItem.get(item.id) ?? [])
      .filter((a) => annotationPasses(a, q, args.tagPathsByAnnotation.get(a.id) ?? []))
      .sort((a, b) => (a.page ?? 0) - (b.page ?? 0) || topOf(b) - topOf(a) || a.createdAt.localeCompare(b.createdAt));
    for (const a of list) {
      const text = a.text ?? '';
      const snippet = words ? markMatches(text, search, ANNOTATION_LENGTH) : markMatches(text, [], ANNOTATION_LENGTH);
      if (snippet == null) continue;
      notes.push({ key: `a:${a.id}`, itemId: item.id, page: a.page, snippet, annotation: a });
    }

    const plain: SearchPassage[] = [];
    let otherPages = 0;
    let pendingPages = 0;
    if (textToo) {
      // Words already inside a shown annotation on the same page.
      const covered = (page: number | null, snippet: string) => {
        const ctx = matchContext(snippet);
        return !!ctx && notes.some((n) => n.page === page && wordRun(n.annotation?.text ?? '').includes(` ${ctx} `));
      };
      const fromPdf = [...(pagesByItem.get(item.id) ?? [])].sort((a, b) => a.page - b.page);
      fromPdf.forEach((p, k) => {
        if (p.snippet && !p.pending && !covered(p.page, p.snippet)) plain.push({ key: `p:${p.page}:${k}`, itemId: item.id, page: p.page, snippet: p.snippet, annotation: null });
      });
      if (fromPdf.length) {
        pendingPages = new Set(fromPdf.filter((p) => p.pending).map((p) => p.page)).size;
        const asked = new Set(fromPdf.filter((p) => p.pending || p.snippet).map((p) => p.page)).size;
        otherPages = Math.max(0, Math.max(...fromPdf.map((p) => p.pageCount)) - asked);
      }
      if (item.body && item.contentSource !== 'drive_pdf') {
        passagesOf(item.body, search).forEach((snippet, k) => {
          if (!covered(null, snippet)) plain.push({ key: `b:${k}`, itemId: item.id, page: null, snippet, annotation: null });
        });
      }
    }

    const passages = [...notes, ...plain];
    if (passages.length || otherPages || pendingPages || (textToo && detailsMatch(item, q.fullText ?? '', search))) {
      out.set(item.id, { passages, annotationCount: notes.length, otherPages, pendingPages });
    }
  }
  return out;
}

/** A passage as a link into the reader: annotations by id, text by page and first matched word. */
export function passageHref(p: SearchPassage): string {
  if (p.annotation) return `/item/${p.itemId}?a=${p.annotation.id}`;
  const word = firstMatch(p.snippet);
  const params = new URLSearchParams();
  if (word) params.set('q', word);
  if (p.page != null) params.set('p', String(p.page));
  const qs = params.toString();
  return `/item/${p.itemId}${qs ? `?${qs}` : ''}`;
}
