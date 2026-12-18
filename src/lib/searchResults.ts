// What a library search finds inside each item (spec §7): its passages, annotations first, then
// plain text (PDF pages from the database, notes and pasted texts here). Pure, so it is tested on
// its own (searchResults.test.ts); matrices use the same rules for their cells.
//
//   • The scope says where the words (Enter) are looked for: Details (the item shows, no passages),
//     Text (details, then text passages), Annotations (annotations whose text has them), All.
//   • Tags reach what they are on: the wanted tags choose annotations by their own tags, and (with
//     All) items by theirs; an item's details and text count only when the item has them.
//   • Without words: with Annotations, every annotation (with the tags, if any) under its item; with
//     All and tags, the items with the tags and the annotations with them. Otherwise null.
//   • A text passage already inside a shown annotation on the same page is left out.

import { itemComment, postText, type Annotation, type Item, type PagePassage } from '@/data/types';
import { itemKeywords } from './keywords';
import { hasAnyTag, hasTags, quickMatch, scopeHasAnnotations, scopeHasText, type LibraryQuery } from './libraryQuery';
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
  const details = `${item.title} ${item.creatorsText} ${item.citekey ?? ''} ${itemKeywords(item).join(' ')} ${itemComment(item)} ${postText(item)}`;
  return matchesSearch(details, search) || quickMatch(item, text);
}

/**
 * For each item (those that passed the filters), what to show under it. Items missing from the map
 * are not shown. Null when there is nothing to look for (see above): then the list is just the items.
 */
export function searchResults(args: {
  sources: Item[];
  annotations: Annotation[];
  tagPathsByAnnotation: Map<string, string[]>;
  /** Each item's tags, for the wanted tags with All. Without it, an item's own tags are not checked. */
  tagPathsByItem?: Map<string, string[]>;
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
  const tagsOn = q.tags.length > 0;
  const inAnnotations = scopeHasAnnotations(q.scope);
  const inItems = q.scope !== 'annotations';
  const inText = words && scopeHasText(q.scope);
  if (!words && !(q.scope === 'annotations' || (q.scope === 'all' && tagsOn))) return null;
  const topOf = args.topOf ?? (() => 0);

  const annotationsByItem = new Map<string, Annotation[]>();
  if (inAnnotations) {
    for (const a of args.annotations) {
      if (a.deletedAt) continue;
      const list = annotationsByItem.get(a.itemId);
      if (list) list.push(a);
      else annotationsByItem.set(a.itemId, [a]);
    }
  }
  const pagesByItem = new Map<string, PagePassage[]>();
  for (const p of inText ? (args.pagePassages ?? []) : []) {
    const list = pagesByItem.get(p.itemId);
    if (list) list.push(p);
    else pagesByItem.set(p.itemId, [p]);
  }
  const annotationPasses = (a: Annotation) => {
    const tags = args.tagPathsByAnnotation.get(a.id) ?? [];
    return hasTags(tags, q.tags, q.tagMode) && !hasAnyTag(tags, q.excludedTags);
  };

  const out = new Map<string, ItemResult>();
  for (const item of sources) {
    // With All, the item's details and text count when it has the wanted tags (with Details and
    // Text, the filters already left out the items without them).
    const itemCounts = inItems && (!tagsOn || !args.tagPathsByItem || hasTags(args.tagPathsByItem.get(item.id) ?? [], q.tags, q.tagMode));

    const notes: SearchPassage[] = [];
    const list = (annotationsByItem.get(item.id) ?? [])
      .filter(annotationPasses)
      .sort((a, b) => (a.page ?? 0) - (b.page ?? 0) || topOf(b) - topOf(a) || a.createdAt.localeCompare(b.createdAt));
    for (const a of list) {
      const text = a.text ?? '';
      const snippet = markMatches(text, words ? search : [], ANNOTATION_LENGTH);
      if (snippet == null) continue;
      notes.push({ key: `a:${a.id}`, itemId: item.id, page: a.page, snippet, annotation: a });
    }

    const plain: SearchPassage[] = [];
    let otherPages = 0;
    let pendingPages = 0;
    if (inText && itemCounts) {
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
    const itself = itemCounts && (words ? detailsMatch(item, q.fullText ?? '', search) : tagsOn);
    if (passages.length || otherPages || pendingPages || itself) {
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
